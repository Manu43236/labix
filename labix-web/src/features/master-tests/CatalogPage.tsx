import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "../../lib/api";
import type { CatalogItem } from "../../domain/types";
import { Switch } from "../../components/ui/Switch";
import { SearchableSelect } from "../../components/ui/SearchableSelect";
import { TestContainersRanges } from "./TestContainersRanges";
import { Drawer } from "../../components/ui/Drawer";
import { PageHeader } from "../../components/ui/PageHeader";
import { Loader } from "../../components/ui/Loader";
import { DataView, Column } from "../../components/ui/DataView";
import { ListToolbar } from "../../components/ui/ListToolbar";
import { ListLayout } from "../../components/ui/ListLayout";
import { Pagination } from "../../components/ui/Pagination";
import { useServerPaged } from "../../lib/useServerPaged";

const Button=(p:any)=><button type={p.type||"button"} disabled={p.disabled} onClick={p.onClick} className={"btn btn-sm "+(p.variant==="outline"?"btn-outline-primary":p.variant==="destructive"?"btn-outline-danger":"btn-primary")+" "+(p.className||"")}>{p.children}</button>;
const Input=(p:any)=><input {...p} className={"form-control form-control-sm "+(p.className||"")} />;
const Badge=(p:any)=><span className="badge bg-secondary">{p.children}</span>;
const Label=(p:any)=><label className="form-label fw-semibold">{p.children}</label>;
type Param = { id?: string; name: string; code?: string | null; resultType: string; unit?: string | null; refLow?: number | string | null; refHigh?: number | string | null; refText?: string | null; options?: string | null };
type Category = { id: string; name: string; tenantId?: string | null };
type Item = CatalogItem & { categoryId?: string; unit?: string | null; method?: string | null; refLow?: number | null; refHigh?: number | null; refText?: string | null; tatHours?: number | null; fastingRequired?: boolean; preparation?: string | null; description?: string | null; isOwnTest?: boolean; parameters?: Param[]; sampleTypes?: string[] };
const SAMPLES = ["BLOOD","SERUM","PLASMA","URINE","STOOL","SEMEN","SPUTUM","SWAB","CSF","FLUID","SALIVA","OTHER"];
// Sample types storable as the legacy enum; anything else is sent as OTHER for
// the back-compat single field while the full list rides in sampleTypes.
const ENUM_SAMPLES = ["BLOOD","SERUM","PLASMA","URINE","STOOL","SWAB","OTHER"];
const sampleLabel = (s: string) => s.split("_").join(" ");
const emptyParam = (): Param => ({ name: "", resultType: "NUMBER", unit: "", refLow: "", refHigh: "", refText: "", options: "" });

// Searchable, free-to-add multi-select for required sample types.
function SampleTypesField({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const add = (raw: string) => { const v = raw.trim().toUpperCase().replace(/\s+/g, "_"); if (v && !value.includes(v)) onChange([...value, v]); setText(""); };
  return (
    <div>
      <div className="d-flex gap-2">
        <input className="form-control form-control-sm" list="lx-sample-suggestions" placeholder="Add sample type (e.g. BLOOD)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(text); } }} />
        <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => add(text)}>Add</button>
        <datalist id="lx-sample-suggestions">{SAMPLES.map((s) => <option key={s} value={s} />)}</datalist>
      </div>
      <div className="lx-chips">{value.length ? value.map((s) => <span key={s} className="lx-chip">{sampleLabel(s)}<button type="button" aria-label={"Remove " + sampleLabel(s)} onClick={() => onChange(value.filter((x) => x !== s))}>×</button></span>) : <span className="text-muted" style={{ fontSize: "var(--lx-text-xs)" }}>No samples added yet</span>}</div>
    </div>
  );
}
const rangeText = (p: Param) => p.refText || (p.refLow != null && p.refLow !== "" && p.refHigh != null && p.refHigh !== "" ? String(p.refLow) + " - " + String(p.refHigh) : "-");
const tatText = (h?: number | null) => !h ? "-" : h < 24 ? h + " hrs" : Math.round(h / 24) + (h === 24 ? " day" : " days");

export function CatalogPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("ALL");
  const [source, setSource] = useState("ALL");
  const [enabledOnly, setEnabledOnly] = useState(false);
  const [detail, setDetail] = useState<Item | null>(null);
  const [drawerPrice, setDrawerPrice] = useState("");
  const [editing, setEditing] = useState<Item | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState<any>({});
  const [params, setParams] = useState<Param[]>([emptyParam()]);
  const list = useServerPaged<Item>(["catalog"], "/master-tests/catalog", { search, category: catFilter, source, enabledOnly });
  const { data: categories } = useQuery({ queryKey: ["test-categories"], queryFn: async () => unwrap<Category[]>(api.get("/master-tests/lab-categories")) });
  // Active units for the select-only unit picker. A test's existing (possibly
  // legacy free-text) unit is merged in so it still shows and isn't lost.
  const { data: units } = useQuery({ queryKey: ["units"], queryFn: async () => unwrap<Array<{ name: string }>>(api.get("/units")) });
  const unitOpts = (current?: string | null) => {
    const names = new Set((units ?? []).map((u) => u.name));
    if (current) names.add(current);
    return [{ value: "", label: "—" }, ...Array.from(names).sort().map((n) => ({ value: n, label: n }))];
  };
  const invalidate = () => { qc.invalidateQueries({ queryKey: ["catalog"] }); qc.invalidateQueries({ queryKey: ["test-categories"] }); qc.invalidateQueries({ queryKey: ["enabled-tests"] }); };
  const toggle = useMutation({ mutationFn: async (v: { id: string; enabled: boolean; price: number }) => api.put("/master-tests/catalog/" + v.id, { enabled: v.enabled, price: v.price }), onSuccess: invalidate });
  const saveTest = useMutation({ mutationFn: async () => { const sampleTypes: string[] = (form.sampleTypes?.length ? form.sampleTypes : ["SERUM"]); const sampleType = sampleTypes.find((s: string) => ENUM_SAMPLES.includes(s)) || "OTHER"; const payload = { ...form, sampleType, sampleTypes, basePrice: Math.round(Number(form.basePrice || 0) * 100), tatHours: form.tatHours === "" || form.tatHours == null ? undefined : Number(form.tatHours), parameters: params.filter((p) => p.name.trim()).map((p) => ({ name: p.name, code: p.code || undefined, resultType: p.resultType, unit: p.unit || undefined, refLow: p.refLow === "" || p.refLow == null ? undefined : Number(p.refLow), refHigh: p.refHigh === "" || p.refHigh == null ? undefined : Number(p.refHigh), refText: p.refText || undefined, options: p.options || undefined })) }; return editing ? api.patch("/master-tests/lab-tests/" + editing.masterTestId, payload) : api.post("/master-tests/lab-tests", payload); }, onSuccess: () => { invalidate(); setFormOpen(false); }, onError: (e: any) => setError(e?.response?.data?.message || "Could not save test") });
  const removeTest = useMutation({ mutationFn: async (id: string) => api.delete("/master-tests/lab-tests/" + id), onSuccess: invalidate });
  const saveCategory = useMutation({ mutationFn: async () => api.post("/master-tests/lab-categories", { name: catName }), onSuccess: () => { invalidate(); setCatOpen(false); setCatName(""); }, onError: (e: any) => setError(e?.response?.data?.message || "Could not save category") });
  const openAdd = () => { setEditing(null); setError(""); setForm({ code: "", name: "", categoryId: categories?.[0]?.id || "", sampleTypes: ["SERUM"], unit: "", method: "", basePrice: "", tatHours: 24, fastingRequired: false, preparation: "", description: "" }); setParams([emptyParam()]); setFormOpen(true); };
  const openEdit = (item: Item) => { setEditing(item); setError(""); setForm({ code: item.code, name: item.name, categoryId: item.categoryId || categories?.find((c) => c.name === item.category)?.id || "", sampleTypes: item.sampleTypes?.length ? item.sampleTypes : [item.sampleType], unit: item.unit || "", method: item.method || "", basePrice: (item.price ?? item.basePrice) / 100, tatHours: item.tatHours ?? "", fastingRequired: !!item.fastingRequired, preparation: item.preparation || "", description: item.description || "" }); setParams(item.parameters?.length ? item.parameters.map((p) => ({ ...p, unit: p.unit || "", refLow: p.refLow ?? "", refHigh: p.refHigh ?? "", refText: p.refText || "", options: p.options || "" })) : [emptyParam()]); setFormOpen(true); };
  const setF = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
  const setP = (idx: number, k: string, v: any) => setParams((ps) => ps.map((p, i) => i === idx ? { ...p, [k]: v } : p));
  const openDetail = (i: Item) => { setDrawerPrice(String((i.price ?? i.basePrice) / 100)); setDetail(i); };
  const columns: Column<Item>[] = [
    { key: "name", header: "Test", primary: true, render: (i) => <><div className="lx-test-name" title={i.name}>{i.name}</div><div className="lx-test-meta"><span>{i.code}</span><Badge>{i.isOwnTest ? "My test" : "Library"}</Badge>{i.fastingRequired ? <Badge>Fasting</Badge> : null}</div></> },
    { key: "category", header: "Category", render: (i) => i.category },
    { key: "sample", header: "Sample", render: (i) => String(i.sampleType).split("_").join(" ") },
    { key: "fields", header: "Fields", render: (i) => i.parameters?.length || 1 },
    { key: "tat", header: "TAT", render: (i) => tatText(i.tatHours) },
    { key: "price", header: "Price (Rs)", render: (i) => <>Rs {(i.price ?? i.basePrice) / 100}</> },
    { key: "enabled", header: "Enabled", render: (i) => <Switch checked={i.enabled} onChange={(v: any) => toggle.mutate({ id: i.masterTestId, enabled: v, price: Number(i.price ?? i.basePrice) })} /> },
  ];
  return (<>
    <ListLayout head={<>
      <PageHeader title="Tests" subtitle="Enable library tests or add your own tests with unlimited result fields." actions={<><Button variant="outline" onClick={() => { setError(""); setCatOpen(true); }}>Add Category</Button><Button onClick={openAdd}>+ Add Test</Button></>} />
      <ListToolbar search={search} onSearch={setSearch} placeholder="Search test or code" pagination={<Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} />}>
        <SearchableSelect value={catFilter} onChange={setCatFilter} options={[{ value: "ALL", label: "All categories" }, ...(categories ?? []).map((c) => ({ value: c.name, label: c.name }))]} />
        <SearchableSelect value={source} onChange={setSource} options={[{ value: "ALL", label: "All tests" }, { value: "OWN", label: "My tests" }, { value: "LIB", label: "Library tests" }]} />
        <Switch checked={enabledOnly} onChange={setEnabledOnly} label="Enabled only" />
        <span className="lx-catalog-count">{list.total} tests</span>
      </ListToolbar>
    </>}>
      {list.isLoading ? <Loader /> : <DataView columns={columns} rows={list.items} rowKey={(i) => i.masterTestId} onRowClick={openDetail} empty={{ icon: "bi-clipboard2-pulse", title: "No tests found", hint: "Enable a library test or add your own." }} />}
    </ListLayout>
    <Drawer open={!!detail} onClose={() => setDetail(null)} width={560} icon="bi-clipboard2-pulse" title={detail ? <>{detail.name} <span className="text-sm text-muted-foreground">{detail.code}</span></> : ""} actions={detail?.isOwnTest ? <><button type="button" className="lx-icon-btn" title="Edit test" onClick={() => { const d = detail; setDetail(null); openEdit(d); }}><i className="bi bi-pencil" /></button><button type="button" className="lx-icon-btn danger" title="Delete test" onClick={() => { if (confirm("Remove this test?")) { removeTest.mutate(detail.masterTestId); setDetail(null); } }}><i className="bi bi-trash" /></button></> : null}>{detail ? <div className="space-y-3 text-sm"><div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:12}}><div><Label>Category</Label><div>{detail.category}</div></div><div><Label>Sample types</Label><div>{(detail.sampleTypes?.length ? detail.sampleTypes : [detail.sampleType]).map(sampleLabel).join(", ")}</div></div><div><Label>TAT</Label><div>{tatText(detail.tatHours)}</div></div><div><Label>Price (Rs)</Label><div className="d-flex gap-2 align-items-center" style={{marginTop:4}}><Input type="number" value={drawerPrice} onChange={(e: any) => setDrawerPrice(e.target.value)} style={{maxWidth:130}} /><Button onClick={() => toggle.mutate({ id: detail.masterTestId, enabled: detail.enabled, price: Math.round(Number(drawerPrice) * 100) })} disabled={toggle.isPending}>Save</Button></div></div><div><Label>Method</Label><div>{detail.method || "-"}</div></div><div><Label>Fasting</Label><div>{detail.fastingRequired ? "Required" : "Not required"}</div></div><div><Label>Source</Label><div>{detail.isOwnTest ? "My test" : "Library"}</div></div><div><Label>Enabled</Label><div>{detail.enabled ? "Yes" : "No"}</div></div></div>{detail.preparation ? <div><Label>Preparation</Label><div>{detail.preparation}</div></div> : null}{detail.description ? <div><Label>Description</Label><div>{detail.description}</div></div> : null}<div><Label>Result fields ({detail.parameters?.length || 1})</Label><table className="mt-1 w-full"><thead><tr className="border-b text-left text-muted-foreground"><th className="py-1">Field</th><th>Type</th><th>Unit</th><th>Reference range</th><th>Options</th></tr></thead><tbody>{(detail.parameters?.length ? detail.parameters : [{ name: detail.name, resultType: "NUMBER", unit: detail.unit, refLow: detail.refLow, refHigh: detail.refHigh, refText: detail.refText }]).map((p, idx) => <tr key={idx} className="border-b"><td className="py-1 font-medium">{p.name}</td><td>{p.resultType}</td><td>{p.unit || "-"}</td><td>{rangeText(p)}</td><td>{p.options || "-"}</td></tr>)}</tbody></table></div><TestContainersRanges masterTestId={detail.masterTestId} parameters={(detail.parameters ?? []).map((p) => ({ id: p.id, name: p.name }))} ownTest={!!detail.isOwnTest} /></div> : null}</Drawer>
    <Drawer open={formOpen} onClose={() => setFormOpen(false)} width={820} icon={editing ? "bi-pencil" : "bi-plus-lg"} title={editing ? "Edit Test" : "Add Test"} footer={<><Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button><Button disabled={!form.name || !form.code || !form.categoryId || saveTest.isPending} onClick={() => saveTest.mutate()}>{editing ? "Save Changes" : "Add Test"}</Button></>}><div className="space-y-4 text-sm">
      <div className="lx-form-grid"><div className="lx-field"><Label>Test name *</Label><Input value={form.name || ""} onChange={(e: any) => setF("name", e.target.value)} placeholder="e.g. Vitamin D Total" /></div><div className="lx-field"><Label>Code *</Label><Input value={form.code || ""} onChange={(e: any) => setF("code", e.target.value.toUpperCase())} placeholder="VITD" /></div><div className="lx-field"><Label>Category *</Label><SearchableSelect value={form.categoryId || ""} onChange={(v) => setF("categoryId", v)} placeholder="Select category" options={(categories ?? []).map((c) => ({ value: c.id, label: c.name }))} /></div><div className="lx-field lx-span-all"><Label>Required sample types</Label><SampleTypesField value={form.sampleTypes || []} onChange={(v) => setF("sampleTypes", v)} /></div><div className="lx-field"><Label>Price (Rs) *</Label><Input type="number" value={form.basePrice ?? ""} onChange={(e: any) => setF("basePrice", e.target.value)} /></div><div className="lx-field"><Label>TAT (hours)</Label><Input type="number" value={form.tatHours ?? ""} onChange={(e: any) => setF("tatHours", e.target.value)} placeholder="24" /></div><div className="lx-field"><Label>Method</Label><Input value={form.method || ""} onChange={(e: any) => setF("method", e.target.value)} placeholder="e.g. CLIA" /></div><div className="lx-field"><Label>Default unit</Label><SearchableSelect value={form.unit || ""} onChange={(v) => setF("unit", v)} placeholder="Select unit" options={unitOpts(form.unit)} /></div><div className="lx-field lx-field-toggle"><Label>Fasting</Label><Switch checked={!!form.fastingRequired} onChange={(v: any) => setF("fastingRequired", v)} label="Required" /></div><div className="lx-field lx-span-all"><Label>Preparation instructions</Label><Input value={form.preparation || ""} onChange={(e: any) => setF("preparation", e.target.value)} placeholder="e.g. Fasting 8-12 hours" /></div></div>
      <div className="lx-params"><div className="lx-params-head"><Label>Result fields</Label><Button type="button" variant="outline" onClick={() => setParams((ps) => [...ps, emptyParam()])}>Add field</Button></div><div className="lx-param-cols"><span>Field name</span><span>Type</span><span>Unit</span><span>Ref low</span><span>Ref high</span><span>Range / options</span><span /></div>{params.map((p, idx) => <div key={idx} className="lx-param-row"><Input placeholder="e.g. Haemoglobin" value={p.name} onChange={(e: any) => setP(idx, "name", e.target.value)} /><SearchableSelect value={p.resultType} onChange={(v) => setP(idx, "resultType", v)} options={[{ value: "NUMBER", label: "Number" }, { value: "TEXT", label: "Text" }, { value: "CHOICE", label: "Choice" }]} /><SearchableSelect value={p.unit || ""} onChange={(v) => setP(idx, "unit", v)} options={unitOpts(p.unit)} /><Input type="number" placeholder="Low" value={p.refLow ?? ""} onChange={(e: any) => setP(idx, "refLow", e.target.value)} /><Input type="number" placeholder="High" value={p.refHigh ?? ""} onChange={(e: any) => setP(idx, "refHigh", e.target.value)} /><Input placeholder={p.resultType === "CHOICE" ? "e.g. Negative, Positive" : "e.g. Negative"} value={p.resultType === "CHOICE" ? (p.options || "") : (p.refText || "")} onChange={(e: any) => setP(idx, p.resultType === "CHOICE" ? "options" : "refText", e.target.value)} /><button type="button" className="lx-icon-btn danger lx-param-remove" title="Remove field" onClick={() => setParams((ps) => ps.filter((_, i) => i !== idx))}><i className="bi bi-trash" /></button></div>)}</div>
      {error ? <div className="rounded-md bg-destructive/10 p-2 text-destructive">{error}</div> : null}</div></Drawer>
    <Drawer open={catOpen} onClose={() => setCatOpen(false)} width={420} icon="bi-folder-plus" title="Add Category" footer={<><Button variant="outline" onClick={() => setCatOpen(false)}>Cancel</Button><Button disabled={!catName.trim() || saveCategory.isPending} onClick={() => saveCategory.mutate()}>Add Category</Button></>}><div className="space-y-3"><div><Label>Category name</Label><Input value={catName} onChange={(e: any) => setCatName(e.target.value)} placeholder="e.g. Microbiology" /></div>{error ? <div className="text-sm text-destructive">{error}</div> : null}</div></Drawer>
  </>);
}
