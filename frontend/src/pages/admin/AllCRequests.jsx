import React, { useState, useEffect, useCallback, useRef } from "react";
import { useToast } from "../../components/ui/toast";
import { crequestService } from "../../services/crequestService";
import {
  FiMessageSquare, FiRefreshCw, FiSearch, FiChevronLeft, FiPaperclip
} from "react-icons/fi";
import { format, isToday, isYesterday } from "date-fns";

const formatMsgTime = (date) => format(new Date(date), "hh:mm a");
const formatChatDate = (date) => {
  const d = new Date(date);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "dd MMM yyyy");
};
const formatListTime = (date) => {
  const d = new Date(date);
  if (isToday(d)) return format(d, "hh:mm a");
  return format(d, "dd MMM");
};

// ─── Admin Chat Panel (read-only) ─────────────────────────────────────────────
const AdminChatPanel = ({ request, stages, onBack }) => {
  const toast = useToast();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentStatus, setCurrentStatus] = useState(request.status);
  const bottomRef = useRef(null);

  useEffect(() => {
    setLoading(true);
    crequestService.getRequestById(request._id)
      .then(res => {
        if (res.success) {
          setMessages(res.data.messages || []);
          setCurrentStatus(res.data.status);
        }
      })
      .catch(() => toast.error("Failed to load conversation."))
      .finally(() => setLoading(false));
  }, [request._id]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const grouped = [];
  let lastDate = null;
  messages.forEach(msg => {
    const d = formatChatDate(msg.createdAt);
    if (d !== lastDate) { grouped.push({ type: "date", label: d }); lastDate = d; }
    grouped.push({ type: "msg", ...msg });
  });

  const stageObj = stages.find(s => s.value === currentStatus);
  const stageLabel = stageObj?.label || currentStatus || "Open";
  const stageColor = stageObj?.color || "#6366f1";

  const BUBBLE = {
    agent: "bg-indigo-600 text-white rounded-br-sm",
    counsellor: "bg-violet-600 text-white rounded-bl-sm",
    admin: "bg-emerald-600 text-white rounded-bl-sm",
    superadmin: "bg-emerald-600 text-white rounded-bl-sm"
  };

  return (
    <div className="flex flex-col h-full">
      {/* Chat Header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-100 shrink-0">
        <button onClick={onBack} className="sm:hidden p-2 rounded-xl hover:bg-slate-100 text-slate-500">
          <FiChevronLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-black text-emerald-600 uppercase tracking-widest">{request.referenceNumber}</span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: stageColor }}>{stageLabel}</span>
          </div>
          <p className="text-sm font-black text-slate-800 truncate">{request.subject}</p>
          <p className="text-xs text-slate-400 font-medium">{request.agentName} ↔ {request.counsellorName}</p>
        </div>
        <div className="text-right text-xs text-slate-300 font-medium hidden sm:block shrink-0">
          <p>{request.messages?.length || 0} messages</p>
          <p>{format(new Date(request.createdAt), "dd MMM yyyy")}</p>
        </div>
      </div>

      {/* Messages */}
      <div 
        className="flex-1 overflow-y-auto px-4 py-4 space-y-2 relative"
        style={{ backgroundColor: "#f3f4f6", backgroundImage: "url('https://transparenttextures.com/patterns/cubes.png')", opacity: 0.95 }}
      >
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <FiRefreshCw className="animate-spin text-slate-400" size={24} />
          </div>
        ) : grouped.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-slate-300 text-sm font-medium">No messages yet.</p>
          </div>
        ) : (
          grouped.map((item, idx) => {
            if (item.type === "date") {
              return (
                <div key={`d-${idx}`} className="flex items-center gap-2 my-3">
                  <div className="flex-1 h-px bg-slate-200" />
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{item.label}</span>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
              );
            }
            if (item.type === "status_change") {
              const stageInfo = stages.find(s => s.value === item.statusValue);
              const stageColorInfo = stageInfo?.color || "#6366f1";
              const stageTitle = stageInfo?.label || item.statusValue;
              return (
                <div key={item._id || idx} className="flex items-center gap-2 my-5">
                  <div className="flex-1 h-px bg-slate-200" />
                  <div className="flex items-center gap-2 px-4 py-1.5 bg-slate-50 border border-slate-200 shadow-sm rounded-full">
                    <span className="w-2 h-2 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: stageColorInfo }} />
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                      STAGE: {stageTitle}
                    </span>
                    <span className="text-[9px] font-medium text-slate-400 ml-1">{formatMsgTime(item.createdAt)}</span>
                  </div>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
              );
            }
            const isRight = item.sender === "agent";
            const bubble = BUBBLE[item.sender] || BUBBLE.agent;
            return (
              <div key={item._id || idx} className={`flex ${isRight ? "justify-end" : "justify-start"} mb-4 w-full`}>
                
                {/* Avatar for Incoming */}
                {!isRight && (
                  <div className="h-7 w-7 rounded-full bg-white shadow-sm border border-slate-200 text-slate-600 flex items-center justify-center text-[10px] font-black shrink-0 self-end mr-2 mb-5">
                    {(item.senderName || "?").split(" ").map(n=>n[0]).join("").slice(0,2).toUpperCase()}
                  </div>
                )}

                <div className={`flex flex-col ${isRight ? "items-end" : "items-start"} max-w-[85%] sm:max-w-[70%]`}>
                  {!isRight && (
                    <span className="text-[10px] font-bold text-slate-500 mb-1 ml-1">{item.senderName} · {item.sender}</span>
                  )}
                  {isRight && (
                    <span className="text-[10px] font-bold text-slate-500 mb-1 mr-1">{item.senderName} · {item.sender}</span>
                  )}
                  
                  {/* Text Message */}
                  {item.message && (
                    <div className={`px-4 py-2.5 rounded-2xl text-[14px] leading-relaxed whitespace-pre-wrap break-words shadow-sm relative ${bubble}`}>
                      {item.message}
                    </div>
                  )}
                  
                  {/* Attachments */}
                  {item.attachments && item.attachments.length > 0 && (
                    <div className={`flex flex-col gap-1.5 mt-1.5 ${isRight ? "items-end" : "items-start"}`}>
                      {item.attachments.map((file, fIdx) => (
                        <a 
                          key={fIdx} 
                          href={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}${file.url}`} 
                          target="_blank" 
                          rel="noreferrer"
                          className={`flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-bold max-w-[220px] shadow-sm border bg-white border-slate-200 text-slate-700 hover:opacity-90 transition-opacity ${isRight ? "rounded-br-sm" : "rounded-bl-sm"}`}
                        >
                          <div className={`p-1.5 rounded-full bg-slate-100 text-slate-500`}>
                            <FiPaperclip size={12} />
                          </div>
                          <span className="truncate">{file.originalName}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  <div className={`flex items-center gap-1 mt-1 ${isRight ? "justify-end mr-1" : "justify-start ml-1"}`}>
                    <span className="text-[10px] font-medium text-slate-400">
                      {formatMsgTime(item.createdAt)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Read-only footer */}
      <div className="px-4 py-3 bg-white border-t border-slate-100 text-center shrink-0">
        <p className="text-xs text-slate-300 font-medium">Admin view — read only</p>
      </div>
    </div>
  );
};

// ─── Main Admin Conversations Page ────────────────────────────────────────────
const AllCRequests = () => {
  const toast = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [stages, setStages] = useState([]);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await crequestService.getAllRequests({ search });
      if (res.success) setRequests(res.data || []);
    } catch {
      toast.error("Failed to load conversations.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { fetchRequests(); }, [fetchRequests]);
  useEffect(() => {
    crequestService.getStages()
      .then(r => { if (r.success) setStages(r.data || []); })
      .catch(() => {});
  }, []);

  const getStageInfo = (status) => {
    const s = stages.find(st => st.value === status);
    return { label: s?.label || status || "Open", color: s?.color || "#64748b" };
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 h-[calc(100vh-64px)] bg-slate-50/50">
      <div className="flex h-full w-full bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-200/60 overflow-hidden relative">
        {/* ── LEFT: List ── */}
        <div className={`w-full sm:w-[340px] lg:w-[380px] flex flex-col border-r border-slate-100 bg-[#fdfdfd] shrink-0 z-10 ${selected ? "hidden sm:flex" : "flex"}`}>
          {/* Header */}
          <div className="px-5 pt-6 pb-4 border-b border-slate-100 bg-white/80 backdrop-blur-xl sticky top-0 z-20">
            <div className="flex items-center justify-between mb-5">
              <h1 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <FiMessageSquare size={16} />
                </div>
                C Requests
              </h1>
              <button
                onClick={fetchRequests}
                disabled={loading}
                className="p-2.5 rounded-full bg-slate-50 border border-slate-200/60 text-slate-500 hover:bg-slate-100 hover:text-emerald-600 transition-all shadow-sm"
              >
                <FiRefreshCw size={14} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
            {/* Search */}
            <div className="relative group">
              <FiSearch size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-emerald-500 transition-colors" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search requests..."
                className="w-full pl-10 pr-4 py-3 bg-slate-50/80 border border-slate-200/60 rounded-full text-sm font-semibold text-slate-800 focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-300 transition-all placeholder:text-slate-400"
              />
            </div>
          </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3, 4].map(i => <div key={i} className="h-16 bg-slate-100 rounded-2xl animate-pulse" />)}
            </div>
          ) : requests.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-12 text-center px-6">
              <div className="h-16 w-16 bg-slate-50 rounded-full flex items-center justify-center mb-3">
                <FiMessageSquare size={24} className="text-slate-300" />
              </div>
              <p className="text-sm font-black text-slate-500">No requests found</p>
              <p className="text-xs text-slate-400 mt-1 font-medium">Agent ↔ Counsellor requests will appear here.</p>
            </div>
          ) : (
            <div className="p-2 space-y-1">
              {requests.map(req => {
                const stg = getStageInfo(req.status);
                const isSelected = selected?._id === req._id;
                return (
                  <button
                    key={req._id}
                    onClick={() => setSelected(req)}
                    className={`w-full flex items-start gap-3 px-3 py-3 rounded-2xl text-left transition-all ${
                      isSelected 
                        ? "bg-emerald-50 border border-emerald-100 shadow-sm shadow-emerald-100/50" 
                        : "hover:bg-slate-50 border border-transparent"
                    }`}
                  >
                    <div className={`h-11 w-11 rounded-full flex items-center justify-center text-xs font-black shrink-0 shadow-sm ${
                      isSelected ? "bg-emerald-600 text-white" : "bg-white border border-slate-200 text-slate-600"
                    }`}>
                      {(req.agentName || "?").split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                      <div className="flex justify-between items-center gap-1 mb-0.5">
                        <span className="text-[13px] font-bold text-slate-700 truncate">{req.agentName}</span>
                        <span className="text-[10px] font-bold text-slate-400 shrink-0">{formatListTime(req.updatedAt)}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate font-semibold mb-1.5 flex items-center gap-1.5">
                        #{req.referenceNumber} <span className="w-1 h-1 rounded-full bg-slate-300"></span> {req.subject}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className="text-[9px] font-black px-2 py-0.5 rounded-full text-white uppercase tracking-widest shadow-sm ml-auto"
                          style={{ backgroundColor: stg.color }}
                        >
                          {stg.label}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── RIGHT: Chat ── */}
      <div className={`flex-1 min-w-0 flex flex-col bg-white ${!selected ? "hidden sm:flex" : "flex"}`}>
        {selected ? (
          <AdminChatPanel
            key={selected._id}
            request={selected}
            stages={stages}
            onBack={() => setSelected(null)}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-slate-50/50">
            <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center shadow-lg shadow-slate-200/50 mb-6 border border-slate-100">
              <FiMessageSquare size={32} className="text-emerald-400" />
            </div>
            <h2 className="text-xl font-black text-slate-800 mb-2">Select a request</h2>
            <p className="text-sm font-semibold text-slate-500 max-w-sm">
              Click on a request from the list to view the conversation and stage changes.
            </p>
          </div>
        )}
      </div>
      </div>
    </div>
  );
};

export default AllCRequests;
