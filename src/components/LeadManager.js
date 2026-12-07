"use client";
import { useState } from "react";
import Link from "next/link";
import { useModal } from "@/components/Modal";
import { 
  Search, 
  Phone, 
  Mail, 
  MessageCircle, 
  Calendar, 
  ChevronDown, 
  ExternalLink,
  MessageSquare,
  Car as CarIcon
} from "lucide-react";

/**
 * Status Metadata
 */
const STATUS_META = {
  NEW:         { label: "New",         bg: "bg-glass/[0.03]",   text: "text-zinc-300",   border: "border-white/[0.06]" },
  CONTACTED:   { label: "Contacted",   bg: "bg-glass/[0.03]",   text: "text-zinc-300",   border: "border-white/[0.06]" },
  INTERESTED:  { label: "Interested",  bg: "bg-glass/[0.03]",   text: "text-zinc-300",   border: "border-white/[0.06]" },
  NEGOTIATING: { label: "Negotiating", bg: "bg-glass/[0.03]",   text: "text-zinc-300",   border: "border-white/[0.06]" },
  SOLD:        { label: "Deal Won",  bg: "bg-accent-wash",   text: "text-[var(--accent)]",   border: "border-accent-dim" },
  DEAD:        { label: "Deal Lost", bg: "bg-rose-500/10",      text: "text-rose-400",      border: "border-rose-500/20" },
};

const STATUSES = Object.keys(STATUS_META);

const fmt    = (n)   => "KES " + Number(n).toLocaleString("en-KE");
const fmtDate = (iso) => new Date(iso).toLocaleDateString("en-KE", { day:"numeric", month:"short", year:"numeric" });
const cleanPhone = (value) => String(value || "").replace(/\D/g, "");

function buildLeadMessage(lead) {
  const customerName = lead?.name || "there";
  const dealerName = "BIDGARI";
  const carLabel = lead?.car ? `${lead.car.year} ${lead.car.make} ${lead.car.model}` : "the car";
  const priceLabel = lead?.car?.price ? fmt(lead.car.price) : "the listed price";

  return [
    `Hi ${customerName},`,
    "",
    `Thanks for your interest in the ${carLabel}.`,
    `I am reaching out from ${dealerName} to help you with availability, pricing (${priceLabel}), and next steps.`,
    "",
    "Would you like to book a viewing or receive a quick walkaround video first?",
  ].join("\n");
}

export default function LeadManager({ leads: initialLeads, countMap, currentStatus, currentSearch, metrics = {} }) {
  const [leads,        setLeads]        = useState(initialLeads);
  const [expanded,     setExpanded]     = useState(null);
  const [noteInputs,   setNoteInputs]   = useState({});
  const [saving,       setSaving]       = useState({});
  const { success } = useModal();

  async function updateStatus(leadId, status) {
    setSaving(prev => ({ ...prev, [leadId]: true }));
    const res = await fetch(`/api/portal/leads/${leadId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status } : l));
    }
    setSaving(prev => ({ ...prev, [leadId]: false }));
  }

  async function addNote(leadId) {
    const note = noteInputs[leadId]?.trim();
    if (!note) return;
    setSaving(prev => ({ ...prev, [`note_${leadId}`]: true }));
    const res = await fetch(`/api/portal/leads/${leadId}/note`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    });
    if (res.ok) {
      const newNote = { id: Date.now(), note, createdAt: new Date().toISOString() };
      setLeads(prev => prev.map(l => l.id === leadId ? { ...l, notes: [newNote, ...(l.notes || [])] } : l));
      setNoteInputs(prev => ({ ...prev, [leadId]: "" }));
      await success("Note saved successfully");
    }
    setSaving(prev => ({ ...prev, [`note_${leadId}`]: false }));
  }

  const totalAll = Object.values(countMap).reduce((s, v) => s + v, 0);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:pb-0">
        {[
          { label: "New Today", value: metrics.newToday ?? 0 },
          { label: "Unanswered", value: metrics.unanswered ?? 0 },
          { label: "Follow-up Due", value: metrics.followUpDue ?? 0 },
        ].map((item) => (
          <div key={item.label} className="min-w-[132px] sm:min-w-0 bg-[#1c1c1c] border border-white/[0.06] rounded-xl px-3 py-2.5 shadow-sm">
            <p className="text-[11px] font-black uppercase tracking-[0.12em] text-zinc-400">{item.label}</p>
            <p className="mt-1 text-xl sm:text-2xl font-black text-white">{item.value}</p>
          </div>
        ))}
      </div>

      {/* Search & Tabs Combined */}
      <div className="flex flex-col gap-4 sm:gap-6 pb-6 sm:pb-8 border-b border-white/[0.06]">
        <div className="flex bg-[#1c1c1c] border border-white/[0.06] p-1 rounded-xl w-full overflow-x-auto shadow-sm">
          {[{ key: "", label: "All", count: totalAll }, ...STATUSES.map(s => ({ key: s, label: STATUS_META[s].label, count: countMap[s] || 0 }))].map(({ key, label, count }) => (
            <Link key={key} href={`/portal/leads?status=${key}&search=${currentSearch}`}
              className={`px-2 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1 sm:gap-2 whitespace-nowrap flex-shrink-0 ${
                currentStatus === key 
                  ? "bg-accent text-[var(--on-accent)] shadow-sm" 
                  : "text-zinc-400 hover:text-white hover:bg-glass/[0.03]"
              }`}>
              {label}
              {count > 0 && (
                <span className={`px-1.5 py-0.5 rounded text-[11px] sm:text-xs font-medium ${
                  currentStatus === key ? "bg-glass/20 text-white" : "bg-glass/[0.03] text-zinc-400"
                }`}>
                  {count}
                </span>
              )}
            </Link>
          ))}
        </div>

        <form method="GET" className="relative group w-full">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-accent transition-colors" size={16} />
          <input name="search" defaultValue={currentSearch} placeholder="Name, phone, email…" 
            className="w-full bg-[#1c1c1c] border border-white/[0.06] rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium text-white placeholder:text-zinc-400 outline-none focus:border-[#2F855A] transition-all shadow-sm" />
          <input type="hidden" name="status" value={currentStatus} />
          {currentSearch && (
            <Link href={`/portal/leads?status=${currentStatus}`} className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white text-xs font-semibold">
              Clear ×
            </Link>
          )}
        </form>
      </div>

      {/* Leads list */}
      {leads.length === 0 ? (
        <div className="bg-[#1c1c1c] border border-white/[0.06] rounded-xl p-8 sm:p-12 md:p-20 text-center shadow-sm">
           <div className="w-16 h-16 sm:w-20 sm:h-20 bg-glass/[0.03] rounded-xl flex items-center justify-center mx-auto mb-4 sm:mb-6">
              <MessageSquare size={32} className="text-zinc-400" />
           </div>
           <p className="text-lg sm:text-xl font-bold text-white mb-2">No enquiries match your criteria</p>
           <p className="text-sm text-zinc-400 mb-6 max-w-xs mx-auto">Enquiries will appear here when customers express interest in your vehicles.</p>
          <Link href="/portal/inventory" className="inline-flex items-center gap-2 px-4 py-2.5 bg-accent hover:bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold rounded-xl transition-colors">
              View Inventory →
           </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {leads.map(lead => {
            const sm = STATUS_META[lead.status] || STATUS_META.NEW;
            const isOpen = expanded === lead.id;
            const img = lead.car?.images?.[0]?.url;
            const leadMessage = buildLeadMessage(lead);
            const whatsappHref = `https://wa.me/${cleanPhone(lead.phone)}?text=${encodeURIComponent(leadMessage)}`;
            const emailSubject = encodeURIComponent(`Regarding your enquiry: ${lead.car?.year} ${lead.car?.make} ${lead.car?.model}`);
            const emailBody = encodeURIComponent(leadMessage);
            return (
              <div key={lead.id} className={`group bg-[#1c1c1c] border transition-all overflow-hidden rounded-xl shadow-sm hover:shadow-md ${
                isOpen ? "border-white/[0.08] shadow-md" : "border-white/[0.06] hover:border-white/[0.08]"
              }`}>
                {/* Lead row */}
                <div onClick={() => setExpanded(isOpen ? null : lead.id)}
                  className="p-4 sm:p-6 flex items-center gap-3 sm:gap-6 cursor-pointer select-none">

                  <div className="w-14 h-10 sm:w-20 sm:h-14 rounded-xl bg-glass/[0.03] border border-white/[0.06] overflow-hidden shrink-0">
                    {img
                      ? <img src={img} alt="" className="w-full h-full object-cover" />
                      : <div className="flex items-center justify-center h-full text-zinc-400"><CarIcon size={20} /></div>
                    }
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h4 className="font-bold text-white text-sm sm:text-base truncate">{lead.name}</h4>
                      <div className={`flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded text-xs font-semibold ${sm.bg} ${sm.text} ${sm.border} border flex-shrink-0`}>
                        {sm.label}
                      </div>
                      {lead.channel === "whatsapp" && (
                        <div className="flex items-center gap-1 text-xs font-semibold text-zinc-300 bg-glass/[0.03] px-2 sm:px-2.5 py-0.5 rounded border border-white/[0.06] flex-shrink-0">
                           <MessageCircle size={10} /> WhatsApp
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 line-clamp-1">
                      <span className="text-white font-sans font-semibold">{lead.car.year} {lead.car.make} {lead.car.model}</span> · {fmtDate(lead.createdAt)}
                    </p>
                    <p className="md:hidden text-xs text-zinc-400 mt-1 flex items-center gap-1">
                      <span>{lead.phone}</span> · <span>{fmtDate(lead.createdAt)}</span>
                    </p>
                  </div>

                  <div className="hidden md:flex flex-col items-end text-right shrink-0">
                    <p className="text-sm font-bold text-white">{lead.phone}</p>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 mt-1">
                      <Calendar size={12} /> {fmtDate(lead.createdAt)}
                    </div>
                  </div>

                  <ChevronDown className={`text-zinc-400 transition-transform duration-300 flex-shrink-0 ${isOpen ? "rotate-180 text-white" : ""}`} size={18} />
                </div>

                {/* Expanded panel */}
                {isOpen && (
                  <div className="bg-[#1c1c1c] border-t border-white/[0.06] px-4 sm:px-6 py-6 sm:py-8">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-10">
                      {/* Left: Engagement Info */}
                      <div>
                        <div className="flex items-center gap-2 mb-4 sm:mb-6">
                           <h5 className="text-xs font-bold uppercase tracking-wide text-zinc-400">Client Profile</h5>
                        </div>
                        
                        <div className="space-y-4 sm:space-y-5 mb-6 sm:mb-8">
                           <div className="flex items-center gap-3 sm:gap-4">
                              <div className="w-10 h-10 rounded-xl bg-[#1c1c1c] border border-white/[0.06] flex items-center justify-center text-zinc-400 flex-shrink-0"><Phone size={16} /></div>
                              <div className="min-w-0">
                                 <p className="text-xs font-bold text-zinc-400 uppercase">Phone</p>
                                 <p className="text-sm font-bold text-white truncate">{lead.phone}</p>
                              </div>
                           </div>
                           <div className="flex items-center gap-3 sm:gap-4">
                              <div className="w-10 h-10 rounded-xl bg-[#1c1c1c] border border-white/[0.06] flex items-center justify-center text-zinc-400 flex-shrink-0"><Mail size={16} /></div>
                              <div className="min-w-0">
                                 <p className="text-xs font-bold text-zinc-400 uppercase">Email</p>
                                 <p className="text-sm font-bold text-white truncate">{lead.email || "Not provided"}</p>
                              </div>
                           </div>
                           <div className="bg-[#1c1c1c] border border-white/[0.06] p-3 sm:p-5 rounded-xl">
                              <p className="text-xs font-bold text-zinc-400 uppercase mb-2 flex items-center gap-2"><MessageSquare size={10} /> Message</p>
                              <p className="text-xs sm:text-sm font-medium text-zinc-300 leading-relaxed">{lead.message || "Enquiry regarding listing."}</p>
                           </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                          <a href={`tel:${lead.phone}`} className="flex items-center justify-center gap-2 bg-accent text-[var(--on-accent)] text-xs font-semibold px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl hover:bg-[var(--accent)] transition-all shadow-sm">
                            <Phone size={14} /> Call
                          </a>
                          {lead.phone && (
                            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 bg-accent text-[var(--on-accent)] text-xs font-semibold px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl hover:bg-[var(--accent)] transition-all shadow-sm">
                              <MessageCircle size={14} /> WhatsApp
                            </a>
                          )}
                          {lead.email && (
                            <a
                              href={`mailto:${lead.email}?subject=${emailSubject}&body=${emailBody}`}
                              className="flex items-center justify-center gap-2 bg-[#1c1c1c] border border-white/[0.06] text-zinc-300 text-xs font-semibold px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl hover:bg-glass/[0.03] transition-all shadow-sm"
                            >
                              <Mail size={14} /> Email
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Right: Status & Timeline */}
                      <div>
                        <div className="flex items-center gap-2 mb-4 sm:mb-6">
                           <h5 className="text-xs font-bold uppercase tracking-wide text-zinc-400">Status & Notes</h5>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-6 sm:mb-8">
                          {STATUSES.map(st => {
                            const m = STATUS_META[st];
                            const isCurrent = lead.status === st;
                            return (
                              <button key={st} onClick={() => updateStatus(lead.id, st)} disabled={saving[lead.id]}
                                className={`flex items-center justify-center gap-1 px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl border text-xs font-semibold transition-all shadow-sm ${
                                  isCurrent 
                                    ? `${m.bg} ${m.text} ${m.border}`
                                    : "bg-[#1c1c1c] text-zinc-400 border-white/[0.06] hover:border-white/[0.08] hover:bg-glass/[0.03]"
                                }`}>
                                {m.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="relative flex items-center mb-6">
                          <input value={noteInputs[lead.id] || ""} onChange={e => setNoteInputs(prev => ({ ...prev, [lead.id]: e.target.value }))}
                            placeholder="Add note…"
                            className="w-full bg-[#1c1c1c] border border-white/[0.06] rounded-xl pl-4 pr-16 py-2.5 text-sm font-medium text-white placeholder:text-zinc-400 outline-none focus:border-white transition-all shadow-sm"
                            onKeyDown={e => e.key === "Enter" && addNote(lead.id)}
                          />
                          <button onClick={() => addNote(lead.id)} disabled={saving[`note_${lead.id}`] || !noteInputs[lead.id]?.trim()}
                            className="absolute right-2 px-2 sm:px-3 py-1.5 bg-accent disabled:bg-glass/[0.03] text-[var(--on-accent)] disabled:text-[var(--on-accent)] rounded-xl text-xs font-semibold transition-all shadow-sm hover:bg-[var(--accent)]">
                            {saving[`note_${lead.id}`] ? "…" : "Save"}
                          </button>
                        </div>

                        {lead.notes?.length > 0 && (
                          <div className="space-y-2 max-h-40 overflow-y-auto">
                             {lead.notes.map((note, idx) => (
                               <div key={note.id || idx} className="bg-[#1c1c1c] border border-white/[0.06] p-3 rounded-xl">
                                  <div className="flex items-center justify-between mb-1 text-xs font-bold text-zinc-400 uppercase gap-2">
                                     <span>Note</span>
                                     <span className="flex-shrink-0">{fmtDate(note.createdAt)}</span>
                                  </div>
                                  <p className="text-xs text-zinc-300 leading-relaxed">{note.note}</p>
                               </div>
                             ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
