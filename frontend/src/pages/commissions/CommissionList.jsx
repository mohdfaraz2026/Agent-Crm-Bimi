import React, { useState, useEffect, useMemo } from 'react';
import {
  FiUpload, FiTrash2, FiSearch,
  FiGlobe, FiMapPin, FiInfo,
  FiExternalLink, FiPlus, FiList, FiRefreshCw,
  FiCopy, FiCheck, FiUsers, FiX, FiRotateCcw
} from 'react-icons/fi';
import { useToast } from '../../components/ui/toast';
import { useSelector } from 'react-redux';
import { useLocation } from 'react-router-dom';
import Select from 'react-select';
import PageHeader from '../../components/layout/PageHeader';
import { commissionService } from '../../services/commissionService';
import brochureService from '../../services/brochureService';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import AgentAssignmentModal from '../brochure/components/AgentAssignmentModal';

const CommissionList = () => {
  const toast = useToast();
  const location = useLocation();
  const { user } = useSelector((s) => s.auth);
  const isTrashView = location.pathname.includes('/commissions/trash');
  const canManageTrash = user?.role === 'SUPER_ADMIN';
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [countries, setCountries] = useState([]);
  const [loadingCpCountries, setLoadingCpCountries] = useState(false);
  const [cpUniversities, setCpUniversities] = useState([]);
  const [loadingUnis, setLoadingUnis] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  // Upload fields
  const [uploadCascade, setUploadCascade] = useState({
    country: '',
    universityId: '',
    universityName: ''
  });
  const [uploadFields, setUploadFields] = useState({
    name: 'Commission',
    file: null
  });
  const [isUploading, setIsUploading] = useState(false);

  // Delete state
  const [deleteItem, setDeleteItem] = useState(null); // { id, action, label }

  // Assignment Modal
  const [_isAssignmentModalOpen, _setAssignmentModalOpen] = useState(false);
  const [selectedUnis, setSelectedUnis] = useState([]);

  const BACKEND_URL = import.meta.env.VITE_API_URL.replace('/api', '');

  useEffect(() => {
    fetchDocuments();
    loadCpCountries();
  }, [isTrashView]);

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const res = await commissionService.getCommissionDocuments({}, { onlyDeleted: isTrashView });
      setDocuments(res?.data || res || []);
    } catch (err) {
      console.error('Fetch Documents Error:', err);
      toast.error("Failed to load commission documents");
    } finally {
      setLoading(false);
    }
  };

  const loadCpCountries = async () => {
    setLoadingCpCountries(true);
    try {
      const response = await brochureService.getCustomProgramCountries();
      const data = response?.data || (Array.isArray(response) ? response : []);
      setCountries(data);
    } catch (err) {
      console.error('Load CP Countries Error:', err);
      toast.error("Failed to load countries");
    } finally {
      setLoadingCpCountries(false);
    }
  };

  const handleCountryChange = async (option) => {
    const country = option?.value || '';
    setUploadCascade({ country, universityId: '', universityName: '' });
    setCpUniversities([]);
    if (country) {
      setLoadingUnis(true);
      try {
        const response = await brochureService.getCustomProgramUniversities(country);
        const data = response?.data || (Array.isArray(response) ? response : []);
        setCpUniversities(data);
      } catch (err) {
        console.error('Load CP Universities Error:', err);
        toast.error("Failed to load universities");
      } finally {
        setLoadingUnis(false);
      }
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!uploadCascade.universityId) return toast.error("Please select a university");
    if (!uploadFields.file) return toast.error("Please select a file to upload");

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('name', uploadFields.name);
      if (uploadFields.file) formData.append('file', uploadFields.file);

      const upId = `custom_uni_${uploadCascade.universityId}`;
      await commissionService.uploadCommissionDocument(upId, formData);

      toast.success("Commission document uploaded!");
      setUploadFields({ name: 'Commission', file: null });
      setUploadCascade({ country: '', universityId: '', universityName: '' });
      fetchDocuments();
    } catch (err) {
      const msg = err?.response?.data?.message || "Upload failed";
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteItem) return;
    try {
      if (isTrashView) {
        if (!canManageTrash) {
          toast.error("Only super admin can manage trash.");
          return;
        }
        if (deleteItem.action === 'restore') {
          await commissionService.restoreCommissionDocument(deleteItem.id);
          toast.success("Document restored");
        } else {
          await commissionService.permanentlyDeleteCommissionDocument(deleteItem.id);
          toast.success("Document permanently deleted");
        }
      } else {
        await commissionService.deleteCommissionDocument(deleteItem.id);
        toast.success("Document moved to trash");
      }
      setDocuments(prev => prev.filter(d => d._id !== deleteItem.id));
      setDeleteItem(null);
    } catch {
      toast.error("Failed to delete document");
    }
  };

  const getFullUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return `${window.location.origin}${url}`;
  };

  const handleCopyUrl = (url, id) => {
    const fullUrl = getFullUrl(url);
    navigator.clipboard.writeText(fullUrl);
    setCopiedId(id);
    toast.success("URL copied to clipboard!");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredDocuments = useMemo(() => {
    if (!searchTerm) return documents;
    const term = searchTerm.toLowerCase();
    return documents.filter(doc =>
      doc.university_program_id?.name?.toLowerCase().includes(term) ||
      doc.university_program_id?.country?.toLowerCase().includes(term)
    );
  }, [documents, searchTerm]);

  const countryOptions = countries && Array.isArray(countries) ? countries.map(c => ({ value: c, label: c })) : [];
  const uniOptions = cpUniversities && Array.isArray(cpUniversities) ? cpUniversities.map(u => ({ value: u._id, label: u.university_name })) : [];

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen pb-24">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', link: '/dashboard' },
          { label: 'Commissions', link: '/commissions' },
          ...(isTrashView ? [{ label: 'Trash' }] : []),
        ]}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{isTrashView ? 'Commission Trash' : 'Commission Management'}</h1>
          <p className="text-slate-500 text-sm mt-1 text-pretty">
            {isTrashView ? 'Restore or permanently delete commission documents.' : 'Manage commission structures for universities'}
          </p>
        </div>
        <button
          onClick={fetchDocuments}
          disabled={loading}
          className="w-full sm:w-auto p-2.5 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-all shadow-sm flex items-center justify-center gap-2 text-sm font-semibold"
        >
          <FiRefreshCw className={`${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Refreshing...' : 'Refresh Data'}
        </button>
      </div>

      {/* TOP SECTION: UPLOAD FORM */}
      {!isTrashView && (
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-8">
        <div className="p-4 md:p-6 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
            <FiPlus size={20} className="text-indigo-600" />
            Create Commission Document
          </h2>
          <div className="text-[10px] sm:text-xs font-semibold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-full uppercase tracking-wider">
            Quick Upload
          </div>
        </div>
        <form onSubmit={handleUpload} className="p-4 sm:p-6 space-y-4 sm:space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 text-sm">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5 ml-1">
                <FiGlobe size={12} className="text-indigo-400" /> Country
              </label>
              <Select
                options={countryOptions}
                isLoading={loadingCpCountries}
                value={countryOptions.find(o => o.value === uploadCascade.country) || null}
                onChange={handleCountryChange}
                placeholder="Select Country..."
                className="react-select-container"
                classNamePrefix="react-select"
                menuPortalTarget={document.body}
                styles={{ menuPortal: base => ({ ...base, zIndex: 9999 }) }}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5 ml-1">
                <FiMapPin size={12} className="text-indigo-400" /> University
              </label>
              <Select
                options={uniOptions}
                isLoading={loadingUnis}
                isDisabled={!uploadCascade.country}
                value={uniOptions.find(o => o.value === uploadCascade.universityId) || null}
                onChange={(opt) => setUploadCascade(prev => ({ ...prev, universityId: opt?.value, universityName: opt?.label }))}
                placeholder="Select University..."
                className="react-select-container"
                classNamePrefix="react-select"
                menuPortalTarget={document.body}
                styles={{ menuPortal: base => ({ ...base, zIndex: 9999 }) }}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1.5 ml-1">
                Document Name
              </label>
              <input
                type="text"
                value={uploadFields.name}
                onChange={e => setUploadFields(p => ({ ...p, name: e.target.value }))}
                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none text-sm font-medium"
                placeholder="Commission"
              />
            </div>
          </div>

          {/* File Row: Visible when university is selected */}
          {uploadCascade.universityId && (
            <div className="space-y-4 animate-in fade-in slide-in-from-top-2 pt-6 border-t border-slate-100">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">
                  Physical File Asset <span className="text-slate-400 font-normal lowercase">(PDF, Excel, Word, CSV)</span>
                </label>
                <input
                  type="file"
                  accept=".pdf,.xls,.xlsx,.doc,.docx,.csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={e => setUploadFields(p => ({ ...p, file: e.target.files[0] }))}
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-100 rounded-lg cursor-pointer file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-[10px] file:font-bold file:uppercase file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 transition-all text-xs mb-1"
                />
                {uploadFields.file && (
                  <div className="flex items-center gap-2 text-[10px] text-emerald-600 font-bold mt-1.5 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100 inline-flex animate-in fade-in zoom-in duration-300">
                    <FiCheck size={12} /> Attached: {uploadFields.file.name}
                  </div>
                )}
              </div>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isUploading || !uploadFields.file}
                  className="w-full sm:w-auto px-10 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isUploading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <FiUpload size={16} /> Upload Document
                    </>
                  )}
                </button>
              </div>
              {!uploadFields.file && (
                <p className="text-[10px] text-amber-500 text-right font-medium">⚠ Please attach a physical file to proceed.</p>
              )}
            </div>
          )}
        </form>
      </div>
      )}

      {/* BOTTOM SECTION: LIST WITH SEARCH */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 md:p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 whitespace-nowrap">
              <FiList className="text-indigo-600" />
              Commission List
            </h3>
            <span className="text-[10px] font-bold text-slate-400 bg-white px-2 py-0.5 rounded-full border border-slate-200 uppercase tracking-widest hidden sm:inline-block">
              {filteredDocuments.length}
            </span>
          </div>

          <div className="relative w-full md:w-80">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Search university or country..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all outline-none font-medium text-slate-700 placeholder:text-slate-300"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-16 text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto mb-4"></div>
            <p className="text-slate-500 text-sm font-medium">Fetching commission records...</p>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="p-16 text-center">
            <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <FiInfo className="h-8 w-8 text-slate-300" />
            </div>
            <p className="text-slate-500 font-medium">
              {searchTerm ? `No matches for "${searchTerm}"` : "No records mapped yet."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50/50 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em] border-b border-slate-100">
                <tr>
                  <th className="px-6 py-4 w-12">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      onChange={(e) => {
                        if (e.target.checked) {
                          const allIds = filteredDocuments
                            .map(d => d.university_program_id?._id || d.university_program_id)
                            .filter(Boolean);
                          setSelectedUnis([...new Set(allIds)]);
                        } else {
                          setSelectedUnis([]);
                        }
                      }}
                      checked={filteredDocuments.length > 0 && filteredDocuments.every(d => {
                        const id = d.university_program_id?._id || d.university_program_id;
                        return id && selectedUnis.includes(id);
                      })}
                    />
                  </th>
                  <th className="px-6 py-4">SN</th>
                  <th className="px-6 py-4">Country</th>
                  <th className="px-6 py-4">University</th>
                  <th className="px-6 py-4">Added Date</th>
                  <th className="px-6 py-4">URL</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/50">
                {filteredDocuments.map((doc, index) => (
                  <tr key={doc._id} className="hover:bg-slate-50/30 transition-colors group/row">
                    <td className="px-6 py-4">
                      <input
                        type="checkbox"
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        checked={selectedUnis.includes(doc.university_program_id?._id || doc.university_program_id)}
                        onChange={() => {
                          const id = doc.university_program_id?._id || doc.university_program_id;
                          if (!id) return;
                          setSelectedUnis(prev =>
                            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
                          );
                        }}
                      />
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-slate-400">{index + 1}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                        {doc.university_program_id?.country || 'N/A'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-bold text-slate-700 text-sm">
                        {doc.university_program_id?.name || 'Unknown University'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs font-bold text-slate-400">
                      {new Date(doc.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleCopyUrl(doc.fileUrl || doc.url, doc._id)}
                          className={`p-1.5 rounded-md transition-all flex items-center gap-1.5 text-xs font-semibold ${copiedId === doc._id
                            ? 'bg-green-50 text-green-600'
                            : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'
                            }`}
                          title="Copy Link"
                        >
                          {copiedId === doc._id ? <FiCheck size={14} /> : <FiCopy size={14} />}
                          {copiedId === doc._id ? 'Copied' : 'Copy URL'}
                        </button>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(doc.fileUrl || doc.url) && (
                          <a
                            href={getFullUrl(doc.fileUrl || doc.url)}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                            title="View / Download"
                          >
                            <FiExternalLink size={16} />
                          </a>
                        )}
                        {/* <button
                          onClick={() => {
                            const id = doc.university_program_id?._id || doc.university_program_id;
                            if (id) {
                              setSelectedUnis([id]);
                              setAssignmentModalOpen(true);
                            }
                          }}
                          className="p-2 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-all"
                          title="Assign Agent"
                        >
                          <FiUsers size={16} />
                        </button> */}
                        <button
                          onClick={() => setDeleteItem({
                            id: doc._id,
                            action: isTrashView ? 'restore' : 'delete',
                            label: doc.name || 'Document',
                          })}
                          className={`p-2 rounded-lg transition-all ${isTrashView ? 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:text-red-600 hover:bg-red-50'}`}
                          title={isTrashView ? 'Restore' : 'Delete'}
                        >
                          {isTrashView ? <FiRotateCcw size={16} /> : <FiTrash2 size={16} />}
                        </button>
                        {isTrashView && (
                          <button
                            onClick={() => setDeleteItem({
                              id: doc._id,
                              action: 'permanent',
                              label: doc.name || 'Document',
                            })}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                            title="Delete Permanently"
                          >
                            <FiTrash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Bulk Action Bar */}
        {selectedUnis.length > 0 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="bg-slate-900 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-6 border border-slate-800 backdrop-blur-md bg-slate-900/90">
              <div className="flex items-center gap-3 pr-6 border-r border-slate-700">
                <div className="w-8 h-8 bg-indigo-600 rounded-full flex items-center justify-center font-bold text-xs ring-4 ring-indigo-500/20">
                  {selectedUnis.length}
                </div>
                <span className="text-sm font-bold tracking-tight">Universities Selected</span>
              </div>
              <div className="flex items-center gap-3">
                {/* <button
                  onClick={() => setAssignmentModalOpen(true)}
                  className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-indigo-600/20"
                >
                  <FiUsers size={14} /> Assign to Agents
                </button> */}
                <button
                  onClick={() => setSelectedUnis([])}
                  className="flex items-center gap-2 px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-black uppercase tracking-widest transition-all border border-slate-700"
                >
                  <FiX size={14} /> Clear
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Agent Assignment Modal */}
      {/* <AgentAssignmentModal
        open={isAssignmentModalOpen}
        onOpenChange={setAssignmentModalOpen}
        selectedUniversityIds={selectedUnis}
        onAssignmentComplete={() => {
          setSelectedUnis([]);
          fetchDocuments();
        }}
      /> */}

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteItem} onOpenChange={o => { if (!o) setDeleteItem(null); }}>
        <AlertDialogContent className="rounded-lg max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              {isTrashView && deleteItem?.action === 'restore' ? <FiRotateCcw /> : <FiTrash2 />}
              {isTrashView
                ? (deleteItem?.action === 'restore' ? 'Restore Commission Document?' : 'Permanently Delete Commission Document?')
                : 'Delete Commission Document?'}
            </AlertDialogTitle>
            <AlertDialogDescription className="pt-2">
              {isTrashView
                ? (deleteItem?.action === 'restore'
                  ? <>Restore <strong>{deleteItem?.label}</strong>?</>
                  : <>This action cannot be undone. <strong>{deleteItem?.label}</strong> will be permanently deleted.</>)
                : <>Are you sure you want to delete <strong>{deleteItem?.label}</strong>? This action cannot be undone.</>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel className="rounded-lg border-slate-200">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className={`rounded-lg text-white transition-all active:scale-95 ${isTrashView && deleteItem?.action === 'restore'
                ? 'bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20'
                : 'bg-red-600 hover:bg-red-700 shadow-lg shadow-red-600/20'}`}
            >
              {isTrashView
                ? (deleteItem?.action === 'restore' ? 'Confirm Restore' : 'Confirm Permanent Delete')
                : 'Confirm Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CommissionList;
