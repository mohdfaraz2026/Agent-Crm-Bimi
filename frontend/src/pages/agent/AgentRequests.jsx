import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import { useToast } from "../../components/ui/toast";
import { crequestService } from "../../services/crequestService";
import {
  FiPlus, FiSend, FiMessageSquare, FiAlertCircle, FiChevronLeft,
  FiRefreshCw, FiX, FiPaperclip, FiCheck, FiCheckCircle
} from "react-icons/fi";
import { format, isToday, isYesterday } from "date-fns";
import { io } from "socket.io-client";

// ─── Helpers ─────────────────────────────────────────────────────────────────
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

const PRIORITY_DOT = { low: "bg-slate-400", normal: "bg-sky-400", high: "bg-rose-500" };

// ─── New Chat Modal ───────────────────────────────────────────────────────────
const NewChatModal = ({ rm, onClose, onCreated }) => {
  const toast = useToast();
  const [form, setForm] = useState({ subject: "", message: "", priority: "normal" });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.subject.trim()) return toast.error("Subject is required.");
    if (!form.message.trim()) return toast.error("Message is required.");
    setLoading(true);
    try {
      const res = await crequestService.createRequest(form);
      if (res.success) {
        toast.success("Request sent to your relationship manager!");
        onCreated(res.data);
        onClose();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to create request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <div>
            <h2 className="text-base font-black text-slate-800">New Request</h2>
            <p className="text-xs text-slate-400 mt-0.5">To: {rm?.fullName || rm?.firstName || "Your RM"}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
            <FiX size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5 block">Subject *</label>
            <input
              type="text"
              value={form.subject}
              onChange={e => setForm(p => ({ ...p, subject: e.target.value }))}
              placeholder="Brief title of your request"
              maxLength={250}
              required
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>
          <div>
            <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5 block">Priority</label>
            <div className="flex gap-2">
              {["low", "normal", "high"].map(p => (
                <button key={p} type="button"
                  onClick={() => setForm(prev => ({ ...prev, priority: p }))}
                  className={`flex-1 py-2 rounded-xl border text-xs font-bold capitalize transition-all ${
                    form.priority === p ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-400 hover:border-slate-300"
                  }`}
                >{p}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5 block">Message *</label>
            <textarea
              value={form.message}
              onChange={e => setForm(p => ({ ...p, message: e.target.value }))}
              placeholder="Describe your request..."
              rows={4}
              required
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none"
            />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-60 flex items-center justify-center gap-2">
              <FiSend size={14} />
              {loading ? "Sending..." : "Send Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Chat Panel ───────────────────────────────────────────────────────────────
const ChatPanel = ({ request, onBack, onUpdated }) => {
  const toast = useToast();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [statusBadge, setStatusBadge] = useState(null);
  const [stages, setStages] = useState([]);
  const bottomRef = useRef(null);

  const [attachments, setAttachments] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const fileInputRef = useRef(null);
  const socketRef = useRef(null);
  
  // Mark as read immediately when opened
  useEffect(() => {
    if (request && request.unreadCountAgent > 0) {
      crequestService.markAsRead(request._id).catch(() => {});
      if (onUpdated) onUpdated({ ...request, unreadCountAgent: 0 });
    }
  }, [request._id]);

  const fetchFull = useCallback(async () => {
    try {
      const res = await crequestService.getRequestById(request._id);
      if (res.success) {
        setMessages(res.data.messages || []);
        setStatusBadge(res.data.status);
      }
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, [request._id]);

  useEffect(() => {
    setLoading(true);
    fetchFull();
    crequestService.getStages().then(r => { if (r.success) setStages(r.data || []); }).catch(() => {});
  }, [fetchFull]);

  // Handle Socket events
  useEffect(() => {
    const socketURL = import.meta.env.VITE_API_URL?.startsWith('http') 
        ? import.meta.env.VITE_API_URL.replace('/api', '') 
        : window.location.origin;
    const socket = io(socketURL, { withCredentials: true });
    socketRef.current = socket;
    
    // Auth user room
    const currentUserId = JSON.parse(localStorage.getItem('user'))?._id;
    if (currentUserId) socket.emit('join_room', currentUserId);
    
    // Subscribe to chat
    socket.emit('join_room', request._id);
    
    socket.on('request_updated', (data) => {
      if (data.requestId === request._id) {
        fetchFull();
        crequestService.markAsRead(request._id).then(() => {
          if (onUpdated) onUpdated({ ...request, unreadCountAgent: 0 });
        }).catch(() => {});
      }
    });

    socket.on('typing_start', (data) => {
      setIsTyping(data.senderName);
    });
    
    socket.on('typing_stop', () => {
      setIsTyping(false);
    });
    
    socket.on('unread_cleared', (data) => {
      if (data.requestId === request._id) {
        if (onUpdated) onUpdated({ ...request, unreadCountCounsellor: 0 });
      }
    });

    return () => { socket.disconnect(); };
  }, [request._id]);

  const handleTyping = (e) => {
    setReply(e.target.value);
    const socket = socketRef.current;
    if (!socket) return;
    const uName = JSON.parse(localStorage.getItem('user'))?.firstName || 'Agent';
    
    if (e.target.value.trim().length > 0) {
      socket.emit('typing_start', { roomId: request._id, senderName: uName });
    } else {
      socket.emit('typing_stop', { roomId: request._id });
    }
    
    // Setup typing debounce stop
    clearTimeout(window.typingTimer);
    window.typingTimer = setTimeout(() => {
      socket.emit('typing_stop', { roomId: request._id });
    }, 2000);
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!reply.trim() && attachments.length === 0) return;
    setSending(true);
    try {
      const res = await crequestService.replyToRequest(request._id, reply.trim(), null, attachments);
      if (res.success) {
        setMessages(res.data.messages || []);
        setStatusBadge(res.data.status);
        if (onUpdated) onUpdated(res.data);
        setReply("");
        setAttachments([]);
        
        // Disable typing immediately on send
        if (socketRef.current) {
          socketRef.current.emit('typing_stop', { roomId: request._id });
        }
      }
    } catch {
      toast.error("Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    if (files.length > 5) return toast.error("Maximum 5 attachments allowed.");
    
    // Check sizes (max 10MB per file)
    for (const f of files) {
      if (f.size > 10 * 1024 * 1024) return toast.error(`File ${f.name} exceeds 10MB limit.`);
    }
    setAttachments(files);
  };

  // Group messages by date
  const grouped = [];
  let lastDate = null;
  messages.forEach(msg => {
    const d = formatChatDate(msg.createdAt);
    if (d !== lastDate) {
      grouped.push({ type: "date", label: d });
      lastDate = d;
    }
    grouped.push({ type: "msg", ...msg });
  });

  // Find stage label
  const stageObj = stages.find(s => s.value === statusBadge);
  const stageLabel = stageObj?.label || (statusBadge || "Open");
  const stageColor = stageObj?.color || "#6366f1";

  const PRIORITY_COLORS = { low: "#94a3b8", normal: "#38bdf8", high: "#f43f5e" };

  return (
    <div className="flex flex-col h-full">
      {/* Chat Header */}
      <div className="flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-100 shrink-0">
        <button onClick={onBack} className="sm:hidden p-2 rounded-xl hover:bg-slate-100 text-slate-500">
          <FiChevronLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-black text-indigo-500 uppercase tracking-widest">{request.referenceNumber}</span>
            <span
              className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white"
              style={{ backgroundColor: stageColor }}
            >
              {stageLabel}
            </span>
            <span className="flex items-center gap-1 text-[10px] font-bold capitalize" style={{ color: PRIORITY_COLORS[request.priority] }}>
              <span className={`w-1.5 h-1.5 rounded-full ${PRIORITY_DOT[request.priority]}`} />
              {request.priority}
            </span>
          </div>
          <p className="text-sm font-black text-slate-800 truncate">{request.subject}</p>
        </div>
        <p className="text-xs text-slate-400 font-medium shrink-0 hidden sm:block">
          To: {request.counsellorName}
        </p>
      </div>

      {/* Messages Area */}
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
            const isMe = item.sender === "agent";
            const displayName = item.sender === "admin" ? "Admin" : item.senderName;

            return (
              <div key={item._id || idx} className={`flex ${isMe ? "justify-end" : "justify-start"} mb-4 w-full`}>
                
                {/* Avatar for Incoming */}
                {!isMe && (
                  <div className="h-7 w-7 rounded-full bg-white shadow-sm border border-slate-200 text-indigo-600 flex items-center justify-center text-[10px] font-black shrink-0 self-end mr-2 mb-5">
                    {(displayName || "?").split(" ").map(n=>n[0]).join("").slice(0,2).toUpperCase()}
                  </div>
                )}

                <div className={`flex flex-col ${isMe ? "items-end" : "items-start"} max-w-[85%] sm:max-w-[70%]`}>
                  {!isMe && (
                    <span className="text-[10px] font-bold text-slate-500 mb-1 ml-1">{displayName}</span>
                  )}
                  
                  {/* Text Message */}
                  {item.message && (
                    <div className={`px-4 py-2.5 rounded-2xl text-[14px] leading-relaxed whitespace-pre-wrap break-words shadow-sm relative ${
                      isMe
                        ? "bg-indigo-600 text-white rounded-br-sm"
                        : "bg-white border border-slate-100 text-slate-800 rounded-bl-sm"
                    }`}>
                      {item.message}
                    </div>
                  )}
                  
                  {/* Attachments */}
                  {item.attachments && item.attachments.length > 0 && (
                    <div className={`flex flex-col gap-1.5 mt-1.5 ${isMe ? "items-end" : "items-start"}`}>
                      {item.attachments.map((file, fIdx) => (
                        <a 
                          key={fIdx} 
                          href={`${import.meta.env.VITE_API_URL?.replace('/api', '') || ''}${file.url}`} 
                          target="_blank" 
                          rel="noreferrer"
                          className={`flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-bold max-w-[220px] shadow-sm border ${
                            isMe ? "bg-indigo-500 border-indigo-400 text-white rounded-br-sm" : "bg-white border-slate-200 text-slate-700 rounded-bl-sm"
                          } hover:opacity-90 transition-opacity`}
                        >
                          <div className={`p-1.5 rounded-full ${isMe ? "bg-indigo-400 text-white" : "bg-slate-100 text-slate-500"}`}>
                            <FiPaperclip size={12} />
                          </div>
                          <span className="truncate">{file.originalName}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  <div className={`flex items-center gap-1 mt-1 ${isMe ? "justify-end mr-1" : "justify-start ml-1"}`}>
                    <span className="text-[10px] font-medium text-slate-400">
                      {formatMsgTime(item.createdAt)}
                    </span>
                    {/* Read Receipts */}
                    {isMe && (
                      <span className={`text-[13px] ${request.unreadCountCounsellor === 0 ? "text-blue-500" : "text-slate-300"}`} title={request.unreadCountCounsellor === 0 ? "Read" : "Delivered"}>
                        {request.unreadCountCounsellor === 0 ? "✓✓" : "✓"}
                      </span>
                    )}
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
      </div>

      {/* Reply Box */}
      <div className="px-4 py-3 bg-[#f0f2f5] border-t border-slate-200 shrink-0">
        {stageObj?.isTerminal || statusBadge?.toLowerCase() === 'closed' || statusBadge?.toLowerCase() === 'resolved' ? (
          <div className="text-center py-2 flex flex-col items-center">
            <div className="bg-slate-200 text-slate-500 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest mb-1 shadow-inner">Closed</div>
            <span className="text-xs font-medium text-slate-400">This conversation has been closed by your relationship manager.</span>
          </div>
        ) : (
          <form onSubmit={handleSend} className="flex flex-col gap-2">
            
            {/* Attachment Previews */}
            {attachments.length > 0 && (
              <div className="flex gap-2 flex-wrap px-2">
                {attachments.map((file, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 px-3 py-1.5 bg-white shadow-sm border border-slate-200 text-indigo-700 rounded-xl text-[11px] font-bold w-max">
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
                placeholder="Type a message"
                rows={1}
                className="flex-1 text-[15px] text-slate-700 bg-white border border-slate-200/60 shadow-sm rounded-3xl px-5 py-3 resize-none focus:outline-none max-h-32 overflow-y-auto placeholder-slate-400 font-medium"
                style={{ minHeight: "44px" }}
              />
              <button
                type="submit"
                disabled={sending || (!reply.trim() && attachments.length === 0)}
                className="h-[44px] w-[44px] flex items-center justify-center bg-indigo-600 hover:bg-indigo-700 text-white rounded-full transition-all disabled:opacity-40 shrink-0 shadow-sm"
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

// ─── Main Page ────────────────────────────────────────────────────────────────
const AgentRequests = () => {
  const { user } = useSelector(state => state.auth);
  const toast = useToast();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [rm, setRm] = useState(user?.relationalManager || null);
  const rm_name = rm ? (rm.fullName || `${rm.firstName || ""} ${rm.lastName || ""}`.trim()) : null;

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await crequestService.getMyRequests();
      if (res.success) setRequests(res.data || []);
    } catch {
      toast.error("Failed to load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
    if (!rm) {
      crequestService.getMyRM().then(res => {
        if (res.success && res.data) setRm(res.data);
      }).catch(err => console.error(err));
    }
  }, [fetchRequests, rm]);

  // Real-time List Listener
  useEffect(() => {
    if (!user?._id) return;
    const socketURL = import.meta.env.VITE_API_URL?.startsWith('http') 
        ? import.meta.env.VITE_API_URL.replace('/api', '') 
        : window.location.origin;
    const socket = io(socketURL, { withCredentials: true });
    socket.emit('join_room', user._id);
    socket.on('request_updated', fetchRequests);
    return () => { socket.disconnect(); };
  }, [user?._id, fetchRequests]);

  const handleCreated = (req) => {
    setRequests(prev => [req, ...prev]);
    setSelected(req);
  };

  const handleUpdated = (updatedReq) => {
    setRequests(prev => prev.map(r => r._id === updatedReq._id ? { ...r, ...updatedReq, messages: undefined } : r));
    setSelected(prev => prev?._id === updatedReq._id ? { ...prev, ...updatedReq } : prev);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 h-[calc(100vh-64px)] bg-slate-50/50">
      <div className="flex h-full w-full bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-200/60 overflow-hidden relative">
        {showModal && rm && (
          <NewChatModal rm={rm} onClose={() => setShowModal(false)} onCreated={handleCreated} />
        )}

        {/* ── LEFT: Conversation List ── */}
        <div className={`w-full sm:w-[340px] lg:w-[380px] flex flex-col border-r border-slate-100 bg-[#fdfdfd] shrink-0 z-10 ${selected ? "hidden sm:flex" : "flex"}`}>
          {/* Header */}
          <div className="px-5 pt-6 pb-4 border-b border-slate-100 bg-white/80 backdrop-blur-xl sticky top-0 z-20">
            <div className="flex items-center justify-between mb-5">
              <h1 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                  <FiMessageSquare size={16} />
                </div>
                Support
              </h1>
              {rm && (
                <button
                  onClick={() => setShowModal(true)}
                  className="p-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-all shadow-sm shadow-indigo-200"
                  title="New Request"
                >
                  <FiPlus size={16} />
                </button>
              )}
            </div>

            {/* RM Info Bar */}
            {rm_name ? (
              <div className="flex items-center gap-3 bg-indigo-50/50 border border-indigo-100 rounded-2xl px-3 py-2.5">
                <div className="h-8 w-8 rounded-full bg-white border border-indigo-100 shadow-sm text-indigo-600 flex items-center justify-center text-[11px] font-black shrink-0">
                  {rm_name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-black text-indigo-900 truncate">{rm_name}</p>
                  <p className="text-[10px] text-indigo-500 font-bold uppercase tracking-widest">RM Assigned</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 bg-amber-50/50 rounded-2xl px-3 py-2.5 border border-amber-200">
                <div className="p-1.5 bg-white rounded-full text-amber-500 shrink-0 shadow-sm"><FiAlertCircle size={14} /></div>
                <p className="text-xs text-amber-800 font-bold">No RM assigned. Contact admin.</p>
              </div>
            )}
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="space-y-3 p-4">
                {[1,2,3].map(i => <div key={i} className="h-16 bg-slate-100 rounded-2xl animate-pulse" />)}
              </div>
            ) : requests.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-12 px-6 text-center">
                <div className="h-16 w-16 bg-slate-50 rounded-full flex items-center justify-center mb-3">
                  <FiMessageSquare size={24} className="text-slate-300" />
                </div>
                <p className="text-sm font-black text-slate-500">No requests yet</p>
                {rm && <p className="text-xs text-slate-400 mt-1 font-medium">Tap + to start a new conversation</p>}
              </div>
            ) : (
              <div className="p-2 space-y-1">
                {requests.map(req => {
                  const isSelected = selected?._id === req._id;
                  return (
                    <button
                      key={req._id}
                      onClick={() => setSelected(req)}
                      className={`w-full flex items-start gap-3 px-3 py-3 rounded-2xl text-left transition-all ${
                        isSelected 
                          ? "bg-indigo-50 border border-indigo-100 shadow-sm shadow-indigo-100/50" 
                          : "hover:bg-slate-50 border border-transparent"
                      }`}
                    >
                      {/* Avatar */}
                      <div className={`h-11 w-11 rounded-full flex items-center justify-center text-xs font-black shrink-0 shadow-sm ${
                        isSelected ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-600"
                      }`}>
                        {(req.counsellorName || "?").split(" ").map(n => n[0]).join("").slice(0,2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0 pt-0.5">
                        <div className="flex justify-between items-center gap-1 mb-0.5">
                          <span className={`text-[13px] font-bold truncate ${req.unreadCountAgent > 0 ? "text-slate-900" : "text-slate-700"}`}>
                            {req.subject}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold shrink-0">
                            {formatListTime(req.updatedAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-semibold mb-1.5 flex items-center gap-1.5">
                          #{req.referenceNumber}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {req.unreadCountAgent > 0 ? (
                            <span className="bg-indigo-600 shadow-sm shadow-indigo-200 text-white text-[9px] px-2 py-0.5 rounded-full font-black tracking-wide">
                              {req.unreadCountAgent} NEW
                            </span>
                          ) : (
                            <span className={`w-2 h-2 rounded-full shrink-0 shadow-sm ${PRIORITY_DOT[req.priority]}`} />
                          )}
                          <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-slate-200 text-slate-500 uppercase tracking-widest shadow-sm ml-auto">
                            {req.status}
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

        {/* ── RIGHT: Chat Panel ── */}
        <div className={`flex-1 flex flex-col min-w-0 bg-white ${!selected ? "hidden sm:flex" : "flex"}`}>
          {selected ? (
            <ChatPanel
              request={selected}
              onBack={() => setSelected(null)}
              onUpdated={handleUpdated}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-slate-50/50">
              <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center shadow-lg shadow-slate-200/50 mb-6 border border-slate-100">
                <FiMessageSquare size={32} className="text-indigo-400" />
              </div>
              <h2 className="text-xl font-black text-slate-800 mb-2">Select a conversation</h2>
              <p className="text-slate-500 text-sm font-semibold max-w-sm">
                Choose a request from the left to view the discussion, or start a new one.
              </p>
              {rm && (
                <button
                  onClick={() => setShowModal(true)}
                  className="mt-6 inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 shadow-md shadow-indigo-200 text-white rounded-full text-sm font-black hover:bg-indigo-700 transition-all"
                >
                  <FiPlus size={16} /> New Request
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AgentRequests;
