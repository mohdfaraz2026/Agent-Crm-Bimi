import React, { useState, useEffect, useCallback, useRef } from "react";
import { useToast } from "../../components/ui/toast";
import { crequestService } from "../../services/crequestService";
import {
  FiMessageSquare, FiRefreshCw, FiSearch, FiChevronLeft, FiPaperclip,
  FiSend, FiX, FiTrash2
} from "react-icons/fi";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import { useSelector } from "react-redux";
import io from "socket.io-client";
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

// ─── Admin Chat Panel ────────────────────────────────────────────────────────
const AdminChatPanel = ({ request, stages, onBack, onUpdated, onDeleted }) => {
  const { user } = useSelector(state => state.auth);
  const toast = useToast();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentStatus, setCurrentStatus] = useState(request.status);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const bottomRef = useRef(null);

  // Form states
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const fileInputRef = useRef(null);
  const [isTyping, setIsTyping] = useState(null);
  const socketRef = useRef(null);

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await crequestService.deleteRequest(request._id);
      if (res.success) {
        toast.success("Request deleted permanently.");
        setDeleteConfirm(false);
        if (onDeleted) onDeleted();
      } else {
        toast.error(res.message || "Failed to delete");
      }
    } catch {
      toast.error("An error occurred during deletion.");
    } finally {
      setIsDeleting(false);
    }
  };

  const fetchChat = useCallback(() => {
    crequestService.getRequestById(request._id)
      .then(res => {
        if (res.success) {
          setMessages(res.data.messages || []);
          setCurrentStatus(res.data.status);
          if (onUpdated) onUpdated(res.data);
        }
      })
      .catch(() => toast.error("Failed to load conversation."))
      .finally(() => setLoading(false));
  }, [request._id, onUpdated, toast]);

  useEffect(() => {
    setLoading(true);
    fetchChat();
  }, [fetchChat]);

  // Read Receipts & Socket
  useEffect(() => {
    if (!user) return;
    
    // Auto-mark as read for admin doesn't exist yet but we listen for updates
    const socketURL = import.meta.env.VITE_API_URL?.startsWith('http') 
        ? import.meta.env.VITE_API_URL.replace('/api', '') 
        : window.location.origin;
    socketRef.current = io(socketURL, { withCredentials: true });
    socketRef.current.emit('join_room', request._id);
    
    socketRef.current.on('request_updated', fetchChat);
    
    socketRef.current.on('typing', ({ senderName }) => {
      setIsTyping(senderName);
    });
    socketRef.current.on('stop_typing', () => {
      setIsTyping(null);
    });

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
    };
  }, [request._id, user, fetchChat]);

  let typingTimeout = null;
  const handleTyping = (e) => {
    setReply(e.target.value);
    if (!socketRef.current) return;
    socketRef.current.emit('typing', { room: request._id, senderName: 'Admin' });
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      socketRef.current.emit('stop_typing', { room: request._id });
    }, 2000);
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    if (attachments.length + files.length > 5) return toast.error("Max 5 attachments allowed.");
    const valid = files.filter(f => f.size <= 5 * 1024 * 1024);
    if (valid.length !== files.length) toast.error("Some files exceed 5MB limit.");
    setAttachments(prev => [...prev, ...valid]);
    e.target.value = null; // reset
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!reply.trim() && attachments.length === 0) return;
    setSending(true);
    try {
      const res = await crequestService.replyToRequest(request._id, reply, null, attachments);
      if (res.success) {
        setReply("");
        setAttachments([]);
        setMessages(res.data.messages);
      } else {
        toast.error(res.message);
      }
    } catch {
      toast.error("Failed to send reply");
    } finally {
      setSending(false);
    }
  };

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, isTyping]);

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
  const isClosed = stageObj?.isTerminal || currentStatus?.toLowerCase() === 'closed';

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
            if (item.type === "handler_change") {
              return (
                <div key={item._id || idx} className="flex items-center gap-2 my-5">
                  <div className="flex-1 h-px bg-slate-200" />
                  <div className="flex items-center gap-2 px-4 py-1.5 bg-slate-50 border border-slate-200 shadow-sm rounded-full">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                      {item.message}
                    </span>
                    <span className="text-[9px] font-medium text-slate-400 ml-1">{formatMsgTime(item.createdAt)}</span>
                  </div>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>
              );
            }
            const isRight = item.sender === "agent";
            const bubble = BUBBLE[item.sender] || BUBBLE.agent;
            const displayName = item.sender === "admin" ? "Admin" : item.senderName;

            return (
              <div key={item._id || idx} className={`flex ${isRight ? "justify-end" : "justify-start"} mb-4 w-full`}>
                
                {/* Avatar for Incoming */}
                {!isRight && (
                  <div className="h-7 w-7 rounded-full bg-white shadow-sm border border-slate-200 text-slate-600 flex items-center justify-center text-[10px] font-black shrink-0 self-end mr-2 mb-5">
                    {(displayName || "?").split(" ").map(n=>n[0]).join("").slice(0,2).toUpperCase()}
                  </div>
                )}

                <div className={`flex flex-col ${isRight ? "items-end" : "items-start"} max-w-[85%] sm:max-w-[70%]`}>
                  {!isRight && (
                    <span className="text-[10px] font-bold text-slate-500 mb-1 ml-1">{displayName} · {item.sender}</span>
                  )}
                  {isRight && (
                    <span className="text-[10px] font-bold text-slate-500 mb-1 mr-1">{displayName} · {item.sender}</span>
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
        {isTyping && (
           <div className="flex flex-col items-start mb-1">
             <span className="text-[10px] font-bold text-slate-400 mb-1 ml-1">{isTyping} is typing...</span>
             <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm w-16">
               <div className="flex gap-1.5 justify-center">
                 <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"></span>
                 <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                 <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
               </div>
             </div>
           </div>
        )}
        <div ref={bottomRef} />

        {/* Delete Confirmation AlertDialog */}
        <AlertDialog open={deleteConfirm} onOpenChange={setDeleteConfirm}>
          <AlertDialogContent className="bg-white rounded-2xl p-6 overflow-hidden max-w-md border border-slate-200 shadow-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-2xl font-bold text-slate-800">
                Are you absolutely sure?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-slate-500 text-base mt-3 leading-relaxed">
                This will permanently delete the request <strong className="text-slate-900">#{request.referenceNumber}</strong> and all associated messages. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="mt-8 flex gap-3">
              <AlertDialogCancel className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-all cursor-pointer">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="flex-1 py-2.5 rounded-xl text-white font-bold transition-all bg-red-600 hover:bg-red-700 shadow-lg shadow-red-100 cursor-pointer border-none"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {/* Reply Box */}
      <div className="px-4 py-3 bg-[#f0f2f5] border-t border-slate-200 shrink-0">
        {isClosed ? (
          <div className="text-center py-4 flex flex-col items-center gap-3">
            <p className="text-xs font-medium text-slate-400 bg-white inline-block px-4 py-1.5 rounded-full shadow-sm border border-slate-200">
              This conversation has been closed and cannot accept new replies.
            </p>
            <button
              onClick={() => setDeleteConfirm(true)}
              disabled={isDeleting}
              className="text-[11px] font-bold text-red-500 hover:text-white hover:bg-red-500 border border-red-500/30 px-4 py-1.5 rounded-full transition-colors shadow-sm disabled:opacity-50 flex items-center gap-1.5"
            >
              <FiTrash2 size={14} />
              {isDeleting ? "Deleting Permanently..." : "Delete Request Permanently"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSend} className="flex flex-col gap-2">
            
            {/* Attachment Previews */}
            {attachments.length > 0 && (
              <div className="flex gap-2 flex-wrap px-2">
                {attachments.map((file, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 px-3 py-1.5 bg-white shadow-sm border border-slate-200 text-emerald-700 rounded-xl text-[11px] font-bold w-max">
                    <FiPaperclip size={12} className="text-slate-400" />
                    <span className="max-w-[150px] truncate">{file.name}</span>
                    <button type="button" onClick={() => setAttachments(p => p.filter((_, i) => i !== idx))} className="ml-1 text-slate-400 hover:text-rose-500"><FiX size={14}/></button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2">
              <input 
                type="file" 
                multiple 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
              />
              <button 
                type="button" 
                onClick={() => fileInputRef.current?.click()}
                className="h-[44px] w-[44px] flex items-center justify-center bg-transparent hover:bg-slate-200/50 text-slate-500 rounded-full transition-all shrink-0"
                title="Attach file"
              >
                <FiPaperclip size={20} />
              </button>
              
              <textarea
                value={reply}
                onChange={handleTyping}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(e); } }}
                placeholder="Type a message as Admin"
                rows={1}
                className="flex-1 text-[15px] text-slate-700 bg-white border border-slate-200/60 shadow-sm rounded-3xl px-5 py-3 resize-none focus:outline-none max-h-32 overflow-y-auto placeholder-slate-400 font-medium"
                style={{ minHeight: "44px" }}
              />
              <button
                type="submit"
                disabled={sending || (!reply.trim() && attachments.length === 0)}
                className="h-[44px] w-[44px] flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white rounded-full transition-all disabled:opacity-40 shrink-0 shadow-sm"
              >
                {sending ? <FiRefreshCw size={18} className="animate-spin" /> : <FiSend size={18} className="mr-0.5" />}
              </button>
            </div>
          </form>
        )}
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
            fetchChat={fetchRequests}
            onBack={() => setSelected(null)}
            onDeleted={() => { fetchRequests(); setSelected(null); }}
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
