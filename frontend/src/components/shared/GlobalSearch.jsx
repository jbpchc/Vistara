import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Car, User, Ticket, Clock3, Loader2 } from 'lucide-react';
import api from '@/api/axios';
import { propertyMatches } from '@/lib/propertyQuery';

/**
 * Admin global search (top bar). Shows grouped results as you type:
 *   Vehicles → owner and property · Residents · Visitor passes · Gate log (visitors and their plates)
 * Enter opens the highlighted result; with nothing highlighted it opens the gate log filtered by the text.
 */
const compact = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
const has = (v, q) => String(v || '').toLowerCase().includes(q);

const GROUPS = [
  { key: 'vehicles', label: 'Vehicles', icon: Car },
  { key: 'residents', label: 'Residents', icon: User },
  { key: 'passes', label: 'Visitor passes', icon: Ticket },
  { key: 'visits', label: 'Gate log', icon: Clock3 },
];

const GlobalSearch = ({ inputRef }) => {
  const navigate = useNavigate();
  const listId = useId();
  const boxRef = useRef(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [lists, setLists] = useState(null);       // vehicles, residents, passes (loaded once)
  const [visits, setVisits] = useState([]);       // gate log rows for the current text
  const [loading, setLoading] = useState(false);

  // Load the registries the first time the box is used.
  const loadLists = async () => {
    if (lists) return;
    const get = (url) => api.get(url).then((r) => r.data.data || []).catch(() => []);
    const [vehicles, residents, passes] = await Promise.all([get('/hub/vehicles'), get('/admin/residents'), get('/hub/visitorPasses')]);
    setLists({ vehicles, residents, passes });
  };

  // Gate log search (visitor name or plate), debounced.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setVisits([]); return undefined; }
    let alive = true;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await api.get(`/logs?${new URLSearchParams({ search: term, status: 'used,checked_in', limit: 5, page: 1 })}`);
        if (alive) setVisits(r.data.data || []);
      } catch { if (alive) setVisits([]); }
      finally { if (alive) setLoading(false); }
    }, 200);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term || !lists) return [];
    const c = compact(term);
    const out = [];
    lists.vehicles.filter((v) => compact(v.plate).includes(c) || has(v.owner, term) || has(v.make, term)).slice(0, 4).forEach((v) => out.push({
      group: 'vehicles', id: `v${v.id}`, title: v.plate, sub: `${v.make} · Owner: ${v.owner} · ${v.property}`,
      to: `/admin/vehicles?q=${encodeURIComponent(v.plate)}&plate=${encodeURIComponent(v.plate)}`,
    }));
    lists.residents.filter((r) => has(r.full_name, term) || (r.Properties || []).some((p) => propertyMatches({ ...p, residentName: r.full_name }, term))).slice(0, 4).forEach((r) => {
      const p = (r.Properties || [])[0];
      out.push({ group: 'residents', id: `r${r.id}`, title: r.full_name, sub: p ? `Block ${p.block}, Lot ${p.lot}${p.street ? ` · ${p.street}` : ''}` : 'No property linked', to: `/admin/residents?q=${encodeURIComponent(r.full_name)}` });
    });
    lists.passes.filter((p) => has(p.guest, term) || has(p.code, term) || has(p.resident, term)).slice(0, 3).forEach((p) => out.push({
      group: 'passes', id: `p${p.id}`, title: `${p.guest} · ${p.code}`, sub: `For ${p.resident} · ${p.property} · ${p.status}`, to: `/admin/passes?q=${encodeURIComponent(p.code)}`,
    }));
    visits.forEach((v) => {
      const prop = v.Property;
      out.push({
        group: 'visits', id: `l${v.id}`, title: `${v.guest_name}${v.plate_number ? ` · ${v.plate_number}` : ''}`,
        sub: `Visitor${prop ? ` to Block ${prop.block}, Lot ${prop.lot}${prop.Resident?.full_name ? ` (${prop.Resident.full_name})` : ''}` : ''} · ${v.status === 'checked_in' ? 'inside now' : 'exited'}`,
        to: `/guard/logs?search=${encodeURIComponent(v.plate_number && compact(v.plate_number).includes(c) ? v.plate_number : v.guest_name)}`,
      });
    });
    return out;
  }, [q, lists, visits]);

  useEffect(() => { setActive(results.length ? 0 : -1); }, [results.length, q]);

  useEffect(() => {
    const h = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const go = (to) => { setOpen(false); setQ(''); navigate(to); };
  const submit = (e) => {
    e.preventDefault();
    if (active >= 0 && results[active]) return go(results[active].to);
    if (q.trim()) go(`/guard/logs?search=${encodeURIComponent(q.trim())}`);
  };
  const onKeyDown = (e) => {
    if (!open && ['ArrowDown', 'ArrowUp'].includes(e.key)) setOpen(true);
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(results.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  const showList = open && q.trim().length > 0;
  const optId = (i) => `${listId}-opt-${i}`;

  return (
    <div ref={boxRef} className="relative hidden md:block">
      <form role="search" onSubmit={submit}
        className="flex items-center gap-2 h-11 pl-4 pr-2 w-[300px] rounded-full border border-input bg-surface-card focus-within:ring-2 focus-within:ring-brand">
        {loading ? <Loader2 className="w-4 h-4 text-ink-muted shrink-0 spin" aria-hidden="true" /> : <Search className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />}
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); loadLists(); }}
          onFocus={() => { loadLists(); if (q) setOpen(true); }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-label="Search person, plate or pass"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? optId(active) : undefined}
          placeholder="Search person, plate, pass…"
          className="flex-1 min-w-0 bg-transparent text-[14px] text-ink placeholder:text-ink-muted/70 focus:outline-none"
        />
        <kbd className="h-7 min-w-[28px] px-2 rounded-lg bg-surface-subtle text-[13px] font-mono text-ink-muted flex items-center justify-center">/</kbd>
      </form>

      {showList && (
        <div className="absolute right-0 z-50 mt-2 w-[420px] max-h-[70vh] overflow-y-auto rounded-2xl border border-line bg-surface-card shadow-xl py-2">
          <ul id={listId} role="listbox" aria-label="Search results">
            {GROUPS.map(({ key, label, icon: Icon }) => {
              const items = results.map((r, i) => ({ ...r, i })).filter((r) => r.group === key);
              if (!items.length) return null;
              return (
                <li key={key} role="presentation">
                  <p className="px-4 pt-2 pb-1 text-[12px] font-semibold uppercase tracking-wider text-ink-muted" aria-hidden="true">{label}</p>
                  <ul role="group" aria-label={label}>
                    {items.map((r) => (
                      <li key={r.id} id={optId(r.i)} role="option" aria-selected={r.i === active}
                        onMouseDown={(e) => { e.preventDefault(); go(r.to); }}
                        onMouseEnter={() => setActive(r.i)}
                        className={`flex items-start gap-3 px-4 py-2.5 cursor-pointer ${r.i === active ? 'bg-surface-subtle' : ''}`}>
                        <Icon className="w-4 h-4 mt-1 text-ink-muted shrink-0" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block text-[14px] font-semibold text-ink truncate">{r.title}</span>
                          <span className="block text-[13px] text-ink-muted truncate">{r.sub}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
          {!results.length && (
            <p className="px-4 py-4 text-[14px] text-ink-muted" role="status">
              {loading || !lists ? 'Searching…' : `No matches for “${q.trim()}”. Press Enter to search the gate log.`}
            </p>
          )}
          {results.length > 0 && (
            <p className="px-4 pt-2 pb-1 text-[12px] text-ink-muted border-t border-line mt-1">↑↓ to move · Enter to open · Esc to close</p>
          )}
        </div>
      )}
    </div>
  );
};

export default GlobalSearch;
