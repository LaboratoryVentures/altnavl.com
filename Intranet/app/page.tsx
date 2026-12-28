"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Image from "next/image";

type Block = { id: string; type: "link" | "text" | "notice"; title: string; body?: string; url?: string };
type AppData = {
  user: { displayName: string; email: string };
  page: { id: string; title: string; description: string };
  blocks: Block[];
  capabilities: { edit: boolean; admin: boolean };
  users?: Array<{ id: string; displayName: string; email: string; status: string; roleId: string; roleName: string }>;
  roles?: Array<{ id: string; name: string }>;
  pages?: Array<{ id: string; title: string }>;
  permissions?: Array<{ roleId: string; pageId: string; canView: boolean; canEdit: boolean; canAdmin: boolean }>;
  audit?: Array<{ id: string; occurredAt: string; eventType: string; success: boolean; targetType?: string }>;
};
const BASE_PATH = "";

function csrf() {
  return document.cookie.split("; ").find((row) => row.startsWith("intranet_csrf="))?.split("=")[1] ?? "";
}

export default function Home() {
  const [data, setData] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<"dashboard" | "users" | "permissions" | "audit">("dashboard");
  const [editing, setEditing] = useState<Block | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`${BASE_PATH}/api/app`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (response.ok) setData(await response.json()); else setData(null);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const response = await fetch(`${BASE_PATH}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(values) });
    if (response.ok) { setLoginError(""); await load(); } else setLoginError((await response.json()).error ?? "Sign in failed.");
  }

  async function mutate(payload: Record<string, unknown>) {
    const response = await fetch(`${BASE_PATH}/api/app`, {
      method: "POST", headers: { "content-type": "application/json", "x-csrf-token": decodeURIComponent(csrf()) },
      body: JSON.stringify(payload),
    });
    if (!response.ok) alert((await response.json().catch(() => ({}))).error ?? "The change could not be saved.");
    await load();
  }

  if (loading) return <main className="center"><div className="loading">Opening your secure workspace…</div></main>;
  if (!data) return (
    <main className="login-shell">
      <section className="brand-panel">
        <div className="brand-logo"><Image src="/Logo.png" alt="Any Lab Test Now" width={340} height={108} priority /></div>
        <p className="eyebrow">Any Lab Test Now</p>
        <h1>Your private workspace, thoughtfully organized.</h1>
        <p>Secure access to the links, policies, and resources your team uses every day.</p>
        <div className="trust-note">Protected access · Activity recorded · Automatic sign-out</div>
      </section>
      <section className="login-panel">
        <form className="login-card" onSubmit={login}>
          <Image className="mobile-logo" src="/Logo.png" alt="Any Lab Test Now" width={260} height={83} priority />
          <h2>Welcome back</h2>
          <p>Sign in to continue to the intranet.</p>
          <label>Email address<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          {loginError && <p className="error" role="alert">{loginError}</p>}
          <button className="primary" type="submit">Sign in securely</button>
          <small>Need help? Contact your intranet administrator.</small>
        </form>
      </section>
    </main>
  );

  const logout = async () => {
    await fetch(`${BASE_PATH}/api/auth/logout`, { method: "POST", headers: { "x-csrf-token": decodeURIComponent(csrf()) } });
    setData(null);
  };

  return (
    <div className="app-shell">
      <aside>
        <div className="logo-row"><Image src="/Logo.png" alt="Any Lab Test Now" width={205} height={66} priority /></div>
        <nav aria-label="Primary">
          <button className={tab === "dashboard" ? "active" : ""} onClick={() => setTab("dashboard")}>⌂ <span>Home</span></button>
          {data.capabilities.admin && <>
            <p>Administration</p>
            <button className={tab === "users" ? "active" : ""} onClick={() => setTab("users")}>♙ <span>People</span></button>
            <button className={tab === "permissions" ? "active" : ""} onClick={() => setTab("permissions")}>◇ <span>Access</span></button>
            <button className={tab === "audit" ? "active" : ""} onClick={() => setTab("audit")}>≡ <span>Activity</span></button>
          </>}
        </nav>
        <div className="profile"><span>{data.user.displayName.slice(0, 2).toUpperCase()}</span><div><strong>{data.user.displayName}</strong><small>{data.user.email}</small></div><button onClick={logout} title="Sign out">↗</button></div>
      </aside>
      <main className="workspace">
        <header><div><p className="eyebrow">{data.capabilities.admin ? "Administrator workspace" : "Team workspace"}</p><h1>{tab === "dashboard" ? data.page.title : tab[0].toUpperCase() + tab.slice(1)}</h1></div><div className="status">● Secure session</div></header>
        {tab === "dashboard" && <Dashboard data={data} mutate={mutate} editing={editing} setEditing={setEditing} />}
        {tab === "users" && <Users data={data} mutate={mutate} />}
        {tab === "permissions" && <Permissions data={data} mutate={mutate} />}
        {tab === "audit" && <Audit data={data} />}
      </main>
    </div>
  );
}

function Dashboard({ data, mutate, editing, setEditing }: { data: AppData; mutate: (p: Record<string, unknown>) => Promise<void>; editing: Block | null; setEditing: (b: Block | null) => void }) {
  const [showForm, setShowForm] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    await mutate({ action: editing ? "content.update" : "content.create", id: editing?.id, position: data.blocks.length, ...values });
    setEditing(null); setShowForm(false);
  }
  const move = async (index: number, delta: number) => {
    const next = [...data.blocks]; const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await mutate({ action: "content.reorder", ids: next.map((b) => b.id) });
  };
  return <section>
    <div className="intranet-hero"><div><span>Secure team workspace</span><h2>Good morning, {data.user.displayName.split(" ")[0]}.</h2><p>{data.page.description || "Everything your team needs, in one secure place."}</p></div>{data.capabilities.edit && <button className="primary" onClick={() => { setEditing(null); setShowForm(true); }}>＋ Add to dashboard</button>}</div>
    <div className="section-title"><div><h3>Quick access</h3><p>Your essential resources and team updates.</p></div><span>{data.blocks.length} items</span></div>
    <div className="cards">
      {data.blocks.length === 0 && <div className="empty"><b>Your dashboard is ready.</b><p>Add a link, announcement, or information block to get started.</p></div>}
      {data.blocks.map((block, i) => <article className={`card ${block.type}`} key={block.id}>
        <div className="card-icon">{block.type === "link" ? "↗" : block.type === "notice" ? "!" : "¶"}</div>
        <div><small>{block.type}</small><h3>{block.title}</h3><p>{block.body}</p>{block.url && <a href={block.url} target="_blank" rel="noreferrer">Open resource →</a>}</div>
        {data.capabilities.edit && <div className="card-actions"><button onClick={() => move(i, -1)} aria-label="Move up">↑</button><button onClick={() => move(i, 1)} aria-label="Move down">↓</button><button onClick={() => { setEditing(block); setShowForm(true); }}>Edit</button><button onClick={() => confirm("Remove this item?") && mutate({ action: "content.delete", id: block.id })}>Remove</button></div>}
      </article>)}
    </div>
    {showForm && <div className="modal-backdrop"><form className="modal" onSubmit={submit}><h2>{editing ? "Edit dashboard item" : "Add dashboard item"}</h2><label>Type<select name="type" defaultValue={editing?.type ?? "link"}><option value="link">Link</option><option value="text">Information</option><option value="notice">Announcement</option></select></label><label>Title<input name="title" defaultValue={editing?.title} required maxLength={120} /></label><label>Description<textarea name="body" defaultValue={editing?.body} maxLength={2000} /></label><label>Link URL<input name="url" type="url" defaultValue={editing?.url} placeholder="https://…" /></label><div className="modal-actions"><button type="button" onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</button><button className="primary">Save item</button></div></form></div>}
  </section>;
}

function Users({ data, mutate }: { data: AppData; mutate: (p: Record<string, unknown>) => Promise<void> }) {
  return <section><div className="section-title"><div><h3>People and accounts</h3><p>Create accounts, assign roles, disable access, or issue a password reset.</p></div></div>
    <form className="inline-form" onSubmit={(e) => { e.preventDefault(); const values = Object.fromEntries(new FormData(e.currentTarget)); void mutate({ action: "user.create", ...values }); e.currentTarget.reset(); }}>
      <input name="displayName" placeholder="Full name" required /><input name="email" type="email" placeholder="Email" required /><input name="password" type="password" minLength={14} placeholder="Temporary password (14+)" required />
      <select name="roleId">{data.roles?.map((r) => <option value={r.id} key={r.id}>{r.name}</option>)}</select><button className="primary">Create user</button>
    </form>
    <div className="table-wrap"><table><thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.users?.map((u) => <tr key={u.id}><td><strong>{u.displayName}</strong><small>{u.email}</small></td><td><select value={u.roleId} onChange={(e) => mutate({ action: "user.role", id: u.id, roleId: e.target.value })}>{data.roles?.map((r) => <option value={r.id} key={r.id}>{r.name}</option>)}</select></td><td><span className={`pill ${u.status}`}>{u.status}</span></td><td><button onClick={() => mutate({ action: "user.status", id: u.id, status: u.status === "active" ? "disabled" : "active" })}>{u.status === "active" ? "Disable" : "Enable"}</button><button onClick={() => { const password = prompt("Enter a new temporary password (14+ characters)"); if (password) void mutate({ action: "user.password", id: u.id, password }); }}>Reset password</button></td></tr>)}</tbody></table></div>
  </section>;
}

function Permissions({ data, mutate }: { data: AppData; mutate: (p: Record<string, unknown>) => Promise<void> }) {
  return <section><div className="section-title"><div><h3>Role and page access</h3><p>Permissions are enforced on the server for every request.</p></div></div>
    <div className="permission-grid">{data.roles?.map((role) => data.pages?.map((page) => {
      const p = data.permissions?.find((x) => x.roleId === role.id && x.pageId === page.id);
      return <article className="permission-card" key={`${role.id}-${page.id}`}><div><strong>{role.name}</strong><small>{page.title}</small></div>{(["canView", "canEdit", "canAdmin"] as const).map((key) => <label key={key}><input type="checkbox" checked={!!p?.[key]} onChange={(e) => mutate({ action: "permission.set", roleId: role.id, pageId: page.id, canView: key === "canView" ? e.target.checked : p?.canView, canEdit: key === "canEdit" ? e.target.checked : p?.canEdit, canAdmin: key === "canAdmin" ? e.target.checked : p?.canAdmin })} /> {key.replace("can", "")}</label>)}</article>;
    }))}</div>
  </section>;
}

function Audit({ data }: { data: AppData }) {
  return <section><div className="section-title"><div><h3>Recent activity</h3><p>The latest 100 security and administrative events.</p></div></div><div className="table-wrap"><table><thead><tr><th>Time</th><th>Event</th><th>Target</th><th>Result</th></tr></thead><tbody>{data.audit?.map((a) => <tr key={a.id}><td>{new Date(a.occurredAt).toLocaleString()}</td><td><strong>{a.eventType.replaceAll(".", " ")}</strong></td><td>{a.targetType ?? "—"}</td><td><span className={`pill ${a.success ? "active" : "disabled"}`}>{a.success ? "Success" : "Failed"}</span></td></tr>)}</tbody></table></div></section>;
}
