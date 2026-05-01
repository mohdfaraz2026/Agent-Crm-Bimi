import React, { useState, useEffect } from "react";
import { FiUsers, FiSearch, FiRefreshCw, FiArrowRight, FiUserCheck, FiFilter, FiBriefcase, FiMail, FiPhone, FiChevronLeft, FiChevronRight, FiClock } from "react-icons/fi";
import PageHeader from "../../components/layout/PageHeader";
import { studentService } from "../../services/studentService";
import { useToast } from "../../components/ui/toast";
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

const ROLES_LIST = ["Admin", "Agent", "Agent Staff", "Counsellor"];

const StudentRecruitmentChange = () => {
  const toast = useToast();
  const [students, setStudents] = useState([]);
  const [allPartners, setAllPartners] = useState([]);
  const [historyLogs, setHistoryLogs] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [loadingPartners, setLoadingPartners] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Filters for Main Student Page
  const [studentSearch, setStudentSearch] = useState("");
  const [agentSearch, setAgentSearch] = useState("");

  // Pagination for Main Student Page
  const [studentLimit, setStudentLimit] = useState(25);
  const [studentPage, setStudentPage] = useState(1);

  // Filters & Pagination for Step 2: Assign Partner
  const [partnerSearch, setPartnerSearch] = useState("");
  const [selectedRoleFilter, setSelectedRoleFilter] = useState("Agent");
  const [partnerLimit, setPartnerLimit] = useState(30); // Step 2: 30 records default
  const [partnerPage, setPartnerPage] = useState(1);

  // Pagination for Recruitment Partner Change History
  const [historyLimit, setHistoryLimit] = useState(25);
  const [historyPage, setHistoryPage] = useState(1);

  // Selection states
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [selectedNewPartner, setSelectedNewPartner] = useState(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const fetchStudents = async () => {
    setLoadingStudents(true);
    try {
      const res = await studentService.getStudents();
      setStudents(res.data || []);
    } catch (error) {
      toast.error("Failed to load students list");
    } finally {
      setLoadingStudents(false);
    }
  };

  const fetchPartners = async () => {
    setLoadingPartners(true);
    try {
      const res = await studentService.getPossiblePartners();
      setAllPartners(res.data || []);
    } catch (error) {
      toast.error("Failed to load recruitment partners list");
    } finally {
      setLoadingPartners(false);
    }
  };

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await studentService.getRecruitmentPartnerHistory();
      setHistoryLogs(res.data || []);
    } catch (error) {
      toast.error("Failed to load recruitment change history");
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchStudents();
    fetchPartners();
    fetchHistory();
  }, []);

  // Filter students based on dual search (student & agent filters)
  const filteredStudents = students.filter((s) => {
    let studentMatches = true;
    let agentMatches = true;

    if (studentSearch) {
      const term = studentSearch.toLowerCase();
      const id = (s.studentId || "").toLowerCase();
      const name = `${s.firstName || ""} ${s.lastName || ""}`.toLowerCase();
      const email = (s.email || "").toLowerCase();
      const phone = (s.phone || "").toLowerCase();
      studentMatches = id.includes(term) || name.includes(term) || email.includes(term) || phone.includes(term);
    }

    if (agentSearch) {
      const term = agentSearch.toLowerCase();
      const referrerId = (s.referrerUniqueId || "").toLowerCase();
      const referrerName = (s.referredByName || "").toLowerCase();
      const referrerCompany = (s.referrerCompany || "").toLowerCase();
      const referrerEmail = (s.referrerEmail || "").toLowerCase();
      const referrerPhone = (s.referrerPhone || "").toLowerCase();
      agentMatches =
        referrerId.includes(term) ||
        referrerName.includes(term) ||
        referrerCompany.includes(term) ||
        referrerEmail.includes(term) ||
        referrerPhone.includes(term);
    }

    return studentMatches && agentMatches;
  });

  // Apply Pagination to Students List
  const totalStudentPages = Math.ceil(filteredStudents.length / studentLimit) || 1;
  const paginatedStudents = filteredStudents.slice((studentPage - 1) * studentLimit, studentPage * studentLimit);

  // Filter partners based on selected role and search term
  const filteredPartners = allPartners.filter((p) => {
    const roleTerm = p.role?.toLowerCase() || "";
    const filterTerm = selectedRoleFilter.toLowerCase();
    if (roleTerm !== filterTerm) return false;

    if (!partnerSearch) return true;
    const term = partnerSearch.toLowerCase();
    const uId = (p.uniqueId || "").toLowerCase();
    const name = (p.name || "").toLowerCase();
    const email = (p.email || "").toLowerCase();
    const company = (p.companyName || "").toLowerCase();
    return uId.includes(term) || name.includes(term) || email.includes(term) || company.includes(term);
  });

  // Apply Pagination to Partners List
  const totalPartnerPages = Math.ceil(filteredPartners.length / partnerLimit) || 1;
  const paginatedPartners = filteredPartners.slice((partnerPage - 1) * partnerLimit, partnerPage * partnerLimit);

  const handleUpdatePartner = async () => {
    if (!selectedStudent || !selectedNewPartner) return;
    try {
      await studentService.changeRecruitmentPartner(selectedStudent._id, {
        newReferrerId: selectedNewPartner.uniqueId || selectedNewPartner._id
      });
      toast.success("Recruitment partner updated successfully!");
      setShowConfirmModal(false);
      setSelectedStudent(null);
      setSelectedNewPartner(null);
      fetchStudents();
      fetchHistory();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update recruitment partner");
    }
  };

  const getPageNumbers = (total) => {
    const pages = [];
    for (let i = 1; i <= total; i++) {
      pages.push(i);
    }
    return pages;
  };

  return (
    <div className="p-4 md:p-6 bg-gray-50 min-h-screen">
      <PageHeader
        breadcrumbs={[
          { label: "Dashboard", link: "/dashboard" },
          { label: "Change Recruitment Partner" },
        ]}
      />

      <div className="mb-6 px-1 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <FiUsers className="text-indigo-600" size={22} />
            Change Recruitment Partner
          </h1>
          <p className="text-gray-500 mt-0.5 text-sm">Transfer and re-attribute a student's assigned source/partner</p>
        </div>
        <button
          onClick={() => {
            fetchStudents();
            fetchPartners();
            fetchHistory();
          }}
          className="self-start flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg text-sm font-medium shadow-sm transition-all"
        >
          <FiRefreshCw className={`${loadingStudents || loadingPartners || loadingHistory ? "animate-spin" : ""}`} />
          Refresh List
        </button>
      </div>

      {!selectedStudent ? (
        /* View 1: Student List View */
        <div className="space-y-6">
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden flex flex-col h-[650px]">
            <div className="p-4 border-b border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-gray-50/50 shrink-0">
              <div>
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Step 1: Select a Student</span>
                <p className="text-[11px] text-gray-400 mt-0.5 leading-tight">Search and click on 'Change' button to open matching recruitment sources</p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                <div className="relative w-full sm:w-64">
                  <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => {
                      setStudentSearch(e.target.value);
                      setStudentPage(1);
                    }}
                    placeholder="Search Student..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-xs transition-all"
                  />
                </div>

                <div className="relative w-full sm:w-64">
                  <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={agentSearch}
                    onChange={(e) => {
                      setAgentSearch(e.target.value);
                      setStudentPage(1);
                    }}
                    placeholder="Search Agent..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-xs transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              {loadingStudents ? (
                <div className="p-12 text-center text-gray-400 text-sm">Loading students list...</div>
              ) : filteredStudents.length === 0 ? (
                <div className="p-12 text-center text-gray-400 text-sm">No students found matching filters.</div>
              ) : (
                <div className="min-w-[1000px] h-full flex flex-col">
                  <div className="grid grid-cols-12 gap-4 px-5 py-3 border-b border-gray-200 bg-gray-100/60 text-xs font-bold text-gray-500 uppercase tracking-wide sticky top-0 z-10 shrink-0">
                    <div className="col-span-3">Student Unique ID & Name</div>
                    <div className="col-span-3">Student Contact (Email, Phone)</div>
                    <div className="col-span-3">Recruitment Partner Details</div>
                    <div className="col-span-2">Partner Contact (Email, Phone)</div>
                    <div className="col-span-1 text-right">Action</div>
                  </div>

                  <div className="flex-1 overflow-y-auto">
                    {paginatedStudents.map((s) => {
                      return (
                        <div
                          key={s._id}
                          className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-gray-100 items-center hover:bg-gray-50/70 transition-colors last:border-0"
                        >
                          {/* Column 1: Student Unique ID & Name */}
                          <div className="col-span-3 min-w-0">
                            <div className="text-[10px] font-black tracking-widest text-indigo-600 uppercase leading-none mb-1">
                              {s.studentId || "No ID"}
                            </div>
                            <div className="text-sm font-black text-gray-800 leading-tight">
                              {s.firstName} {s.lastName}
                            </div>
                          </div>

                          {/* Column 2: Student Contact Details */}
                          <div className="col-span-3 min-w-0 text-xs text-gray-600 font-medium">
                            <div className="flex items-center gap-2 mb-1 truncate">
                              <FiMail className="shrink-0 text-gray-400" />
                              <span className="truncate">{s.email || "N/A"}</span>
                            </div>
                            <div className="flex items-center gap-2 truncate">
                              <FiPhone className="shrink-0 text-gray-400" />
                              <span>{s.phone || "N/A"}</span>
                            </div>
                          </div>

                          {/* Column 3: Partner Details */}
                          <div className="col-span-3 min-w-0">
                            {s.referrerUniqueId && s.referrerUniqueId !== "N/A" ? (
                              <div>
                                <div className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded uppercase leading-none inline-block mb-1">
                                  Partner ID: {s.referrerUniqueId}
                                </div>
                                <div className="text-sm font-black text-gray-800 leading-tight">
                                  {s.referredByName || "N/A"}
                                </div>
                                {s.referrerCompany && s.referrerCompany !== "N/A" && (
                                  <div className="text-xs text-gray-400 font-medium leading-normal flex items-center gap-1 mt-0.5">
                                    <FiBriefcase className="shrink-0" />
                                    <span>{s.referrerCompany}</span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs font-semibold text-gray-400 italic">No recruitment partner</span>
                            )}
                          </div>

                          {/* Column 4: Partner Contact */}
                          <div className="col-span-2 min-w-0 text-xs text-gray-600 font-medium">
                            {s.referrerUniqueId && s.referrerUniqueId !== "N/A" ? (
                              <div className="space-y-1">
                                {s.referrerEmail && s.referrerEmail !== "N/A" && (
                                  <div className="flex items-center gap-2 truncate leading-tight">
                                    <FiMail className="shrink-0 text-gray-400" />
                                    <span className="truncate">{s.referrerEmail}</span>
                                  </div>
                                )}
                                {s.referrerPhone && s.referrerPhone !== "N/A" && (
                                  <div className="flex items-center gap-2 truncate leading-tight">
                                    <FiPhone className="shrink-0 text-gray-400" />
                                    <span>{s.referrerPhone}</span>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-gray-300 font-medium italic">-</span>
                            )}
                          </div>

                          {/* Action column */}
                          <div className="col-span-1 text-right shrink-0">
                            <button
                              onClick={() => setSelectedStudent(s)}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-1.5 px-4 rounded-lg text-xs shadow-sm hover:shadow transition-all"
                            >
                              Change
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Pagination for Main Student Page */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Show</span>
                <select
                  value={studentLimit}
                  onChange={(e) => {
                    setStudentLimit(Number(e.target.value));
                    setStudentPage(1);
                  }}
                  className="px-2 py-1.5 bg-white border border-gray-200 rounded text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
                <span className="text-xs font-semibold text-gray-400">entries of {filteredStudents.length}</span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  disabled={studentPage === 1}
                  onClick={() => setStudentPage((prev) => Math.max(prev - 1, 1))}
                  className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  <FiChevronLeft size={16} />
                </button>

                {getPageNumbers(totalStudentPages).map((p) => {
                  const isActive = studentPage === p;
                  return (
                    <button
                      key={p}
                      onClick={() => setStudentPage(p)}
                      className={`min-w-[32px] h-8 text-xs font-bold rounded-lg border transition-all ${
                        isActive
                          ? "bg-indigo-600 border-indigo-600 text-white"
                          : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}

                <button
                  disabled={studentPage === totalStudentPages}
                  onClick={() => setStudentPage((prev) => Math.min(prev + 1, totalStudentPages))}
                  className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  <FiChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Change History section exactly as requested by user */}
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden flex flex-col min-h-[300px]">
            <div className="p-4 bg-gray-50 border-b border-gray-100 flex items-center gap-2">
              <FiClock className="text-indigo-600" size={18} />
              <div>
                <span className="text-xs font-bold text-gray-600 uppercase tracking-wide">Recruitment Partner Change History</span>
                <p className="text-[11px] text-gray-400 leading-tight">View a timeline of all completed partner transfers in the system</p>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              {loadingHistory ? (
                <div className="p-8 text-center text-gray-400 text-sm">Loading change history...</div>
              ) : historyLogs.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-sm italic">No recruitment partner changes found in the system logs.</div>
              ) : (
                <div className="min-w-[800px] flex-1 flex flex-col">
                  <div className="grid grid-cols-12 gap-4 px-5 py-2.5 border-b border-gray-200 bg-gray-100/50 text-xs font-bold text-gray-500 uppercase tracking-wide sticky top-0">
                    <div className="col-span-2">Date & Time</div>
                    <div className="col-span-2">Performed By</div>
                    <div className="col-span-8">Description & Detail</div>
                  </div>

                  <div className="divide-y divide-gray-100 flex-1 overflow-y-auto">
                    {historyLogs.slice((historyPage - 1) * historyLimit, historyPage * historyLimit).map((log) => {
                      return (
                        <div key={log._id} className="grid grid-cols-12 gap-4 px-5 py-3 text-xs items-center hover:bg-gray-50/50 transition-colors">
                          <div className="col-span-2 text-gray-500 font-medium">
                            {new Date(log.createdAt).toLocaleString()}
                          </div>
                          <div className="col-span-2 text-gray-700 font-bold">
                            {log.userName || "N/A"}
                            <span className="block text-[10px] text-gray-400 font-normal uppercase">
                              Role: {log.userRole || "N/A"}
                            </span>
                          </div>
                          <div className="col-span-8 text-gray-700 leading-normal font-medium break-words">
                            {log.description}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* History Pagination bar precisely as user explicitly instructed */}
                  <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-4 shrink-0 mt-auto">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Show</span>
                      <select
                        value={historyLimit}
                        onChange={(e) => {
                          setHistoryLimit(Number(e.target.value));
                          setHistoryPage(1);
                        }}
                        className="px-2 py-1 bg-white border border-gray-200 rounded text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      >
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                      </select>
                      <span className="text-xs font-semibold text-gray-400">entries of {historyLogs.length}</span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        disabled={historyPage === 1}
                        onClick={() => setHistoryPage((prev) => Math.max(prev - 1, 1))}
                        className="p-1 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                      >
                        <FiChevronLeft size={16} />
                      </button>

                      {getPageNumbers(Math.ceil(historyLogs.length / historyLimit) || 1).map((p) => {
                        const isActive = historyPage === p;
                        return (
                          <button
                            key={p}
                            onClick={() => setHistoryPage(p)}
                            className={`min-w-[28px] h-7 text-xs font-bold rounded-lg border transition-all ${
                              isActive
                                ? "bg-indigo-600 border-indigo-600 text-white"
                                : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                            }`}
                          >
                            {p}
                          </button>
                        );
                      })}

                      <button
                        disabled={historyPage === (Math.ceil(historyLogs.length / historyLimit) || 1)}
                        onClick={() => setHistoryPage((prev) => Math.min(prev + 1, Math.ceil(historyLogs.length / historyLimit) || 1))}
                        className="p-1 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                      >
                        <FiChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* View 2: Assign New Recruitment Partner View */
        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden flex flex-col h-[700px]">
          <div className="p-4 bg-gray-50 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shrink-0">
            <div>
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Step 2: Assign New Recruitment Partner</span>
              <div className="text-sm font-black text-gray-800 leading-tight mt-0.5">
                Target Student: {selectedStudent.firstName} {selectedStudent.lastName}
              </div>
            </div>
            <button
              onClick={() => {
                setSelectedStudent(null);
                setSelectedNewPartner(null);
              }}
              className="flex items-center gap-2 text-xs font-black text-indigo-600 bg-indigo-50 border border-indigo-200 px-4 py-2 rounded-lg hover:bg-indigo-100 transition-colors shadow-sm"
            >
              <FiChevronLeft size={16} /> Go Back to Step 1
            </button>
          </div>

          <div className="p-4 border-b border-gray-100 bg-white grid grid-cols-12 gap-4 shrink-0">
            {/* Filter by Role exactly as user specified */}
            <div className="col-span-12 md:col-span-7 flex flex-wrap items-center gap-1.5">
              {ROLES_LIST.map((role) => {
                const isActive = selectedRoleFilter === role;
                return (
                  <button
                    key={role}
                    onClick={() => {
                      setSelectedRoleFilter(role);
                      setSelectedNewPartner(null);
                      setPartnerPage(1);
                    }}
                    className={`text-xs font-bold px-3 py-2 rounded-lg border transition-all ${
                      isActive
                        ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50 hover:border-gray-300"
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>

            {/* Partner Search precisely requested by user */}
            <div className="col-span-12 md:col-span-5 relative">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={partnerSearch}
                onChange={(e) => {
                  setPartnerSearch(e.target.value);
                  setPartnerPage(1);
                }}
                placeholder={`Search ${selectedRoleFilter} by Name, ID, Company...`}
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-xs transition-all"
              />
            </div>
          </div>

          {/* List of Partners matching Role with internal pagination */}
          <div className="flex-1 overflow-auto p-4 flex flex-col">
            {loadingPartners ? (
              <div className="p-12 text-center text-gray-400 text-sm">Loading recruitment sources...</div>
            ) : filteredPartners.length === 0 ? (
              <div className="p-12 text-center text-gray-400 text-sm">
                No recruitment partners found matching the role of "{selectedRoleFilter}".
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 flex-1 auto-rows-min">
                {paginatedPartners.map((p) => {
                  const isSelected = selectedNewPartner?.uniqueId === p.uniqueId || selectedNewPartner?._id === p._id;
                  return (
                    <div
                      key={p._id}
                      onClick={() => setSelectedNewPartner(p)}
                      className={`p-3.5 border rounded-xl cursor-pointer transition-all flex items-center justify-between group ${
                        isSelected
                          ? "bg-emerald-50 border-emerald-400 ring-4 ring-emerald-50"
                          : "bg-white border-gray-100 hover:border-indigo-200 hover:bg-gray-50/40"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[9px] font-black text-indigo-600 uppercase tracking-wider mb-0.5">
                          {p.uniqueId || "No ID"}
                        </div>
                        <div className="text-sm font-black text-gray-800 leading-tight group-hover:text-indigo-600 transition-colors">
                          {p.name}
                        </div>
                        <div className="text-xs text-gray-400 font-medium truncate mt-0.5">{p.email || "N/A"}</div>
                        {p.companyName && p.companyName !== "N/A" && (
                          <div className="text-[11px] text-gray-500 mt-1 flex items-center gap-1 font-semibold">
                            <FiBriefcase className="shrink-0 text-gray-300" />
                            <span>{p.companyName}</span>
                          </div>
                        )}
                      </div>
                      {isSelected ? (
                        <span className="shrink-0 text-xs font-bold text-emerald-600 bg-white border border-emerald-200 px-2 py-1 rounded-full flex items-center gap-1 shadow-sm">
                          <FiUserCheck size={14} /> Selected
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs font-bold text-gray-400 bg-white border border-gray-200 group-hover:border-indigo-200 group-hover:text-indigo-600 group-hover:bg-indigo-50 px-2.5 py-1 rounded-full transition-all">
                          Select
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pagination for Partner precisely as requested by user */}
          <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Show</span>
              <select
                value={partnerLimit}
                onChange={(e) => {
                  setPartnerLimit(Number(e.target.value));
                  setPartnerPage(1);
                }}
                className="px-2 py-1 bg-white border border-gray-200 rounded text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value={30}>30</option>
                <option value={60}>60</option>
                <option value={100}>100</option>
              </select>
              <span className="text-xs font-semibold text-gray-400">entries of {filteredPartners.length}</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                disabled={partnerPage === 1}
                onClick={() => setPartnerPage((prev) => Math.max(prev - 1, 1))}
                className="p-1 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <FiChevronLeft size={16} />
              </button>

              {getPageNumbers(totalPartnerPages).map((p) => {
                const isActive = partnerPage === p;
                return (
                  <button
                    key={p}
                    onClick={() => setPartnerPage(p)}
                    className={`min-w-[28px] h-7 text-xs font-bold rounded-lg border transition-all ${
                      isActive
                        ? "bg-indigo-600 border-indigo-600 text-white"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}

              <button
                disabled={partnerPage === totalPartnerPages}
                onClick={() => setPartnerPage((prev) => Math.min(prev + 1, totalPartnerPages))}
                className="p-1 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <FiChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Previous vs New difference screen exactly as user explicitly instructed */}
          {selectedNewPartner && (
            <div className="p-4 bg-gray-50 border-t border-gray-200 flex flex-col md:flex-row items-center justify-between gap-4 shrink-0 shadow-inner">
              <div className="flex flex-col md:flex-row items-center gap-4 text-xs font-bold">
                <div className="bg-white border border-red-100 px-3.5 py-2.5 rounded-lg text-red-600 shadow-sm min-w-[200px]">
                  <span className="block text-[10px] text-gray-400 uppercase tracking-widest mb-0.5">Previous Partner</span>
                  <span className="text-sm font-black block">
                    {selectedStudent.referrerUniqueId || "No ID Assigned"}
                  </span>
                  <span className="text-gray-500 leading-tight block">
                    {selectedStudent.referredByName || "N/A"}
                  </span>
                </div>

                <FiArrowRight size={20} className="text-gray-400 rotate-90 md:rotate-0" />

                <div className="bg-white border border-emerald-200 px-3.5 py-2.5 rounded-lg text-emerald-600 shadow-sm min-w-[200px]">
                  <span className="block text-[10px] text-gray-400 uppercase tracking-widest mb-0.5">New Recruitment Partner</span>
                  <span className="text-sm font-black block">
                    {selectedNewPartner.uniqueId || "No ID"}
                  </span>
                  <span className="text-gray-500 leading-tight block">
                    {selectedNewPartner.name}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setShowConfirmModal(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-6 rounded-xl text-sm shadow hover:shadow-md transition-all self-stretch md:self-center"
              >
                Save Changes
              </button>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal */}
      <AlertDialog open={showConfirmModal} onOpenChange={() => setShowConfirmModal(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-indigo-600 flex items-center gap-2">
              <FiUserCheck size={18} />
              Confirm Change of Recruitment Partner
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to change the associated Recruitment Partner of{" "}
              <strong>
                {selectedStudent?.firstName} {selectedStudent?.lastName}
              </strong>{" "}
              from{" "}
              <strong>
                {selectedStudent?.referrerUniqueId || "N/A"} ({selectedStudent?.referredByName || "N/A"})
              </strong>{" "}
              to{" "}
              <strong>
                {selectedNewPartner?.uniqueId || "N/A"} ({selectedNewPartner?.name})
              </strong>
              ? This transfer is permanent and a fully logged audit record will be created.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleUpdatePartner} className="bg-indigo-600 hover:bg-indigo-700 text-white">
              Confirm & Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default StudentRecruitmentChange;
