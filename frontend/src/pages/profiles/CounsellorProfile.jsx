import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { ChevronLeft, Mail, Phone, Lock, UserCircle2, XCircle } from "lucide-react";
import { ROLES } from "../../utils/constants";
import counsellorService from "../../services/counsellorService";
import { useToast } from "../../components/ui/toast";

const ProfileField = ({ label, value, mono = false }) => (
  <div className="space-y-1">
    <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">{label}</label>
    <div className={`bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 ${mono ? "font-mono" : ""}`}>
      {value || <span className="text-gray-400 italic">Not Provided</span>}
    </div>
  </div>
);

const CounsellorProfile = () => {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const toast = useToast();
  const [counsellorData, setCounsellorData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let userId = user?.id || user?._id;
    if (user?.role === ROLES.COUNSELLOR_STAFF) {
      userId = user?.counsellor_id;
    }

    if (userId) {
      fetchCounsellorProfile(userId);
    } else {
      setLoading(false);
    }
  }, [user?.id, user?._id, user?.counsellor_id, user?.role]);

  const fetchCounsellorProfile = async (userId) => {
    try {
      setLoading(true);
      const response = await counsellorService.getCounsellorById(userId);
      const data = response.data?.counsellor || response.counsellor || response.data || response;
      setCounsellorData(data);
    } catch (err) {
      console.error("Error fetching counsellor profile:", err);
      toast.error("Failed to load profile data");
    } finally {
      setLoading(false);
    }
  };

  if (loading && !counsellorData) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-violet-600"></div>
          <p className="text-gray-500 font-medium">Loading profile data...</p>
        </div>
      </div>
    );
  }

  if (!counsellorData) {
    return (
      <div className="flex justify-center items-center min-h-[60vh] bg-gray-50 p-4">
        <div className="text-center p-8 bg-white rounded-2xl shadow-lg border border-red-100 max-w-md">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <XCircle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Failed to Load Profile</h2>
          <p className="text-gray-500 mb-6 text-sm">We ran into an issue loading your profile data. Please try again.</p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 bg-gray-900 text-white rounded-xl font-bold hover:bg-black transition-all text-sm"
          >
            Reload Page
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/dashboard")}
          className="flex items-center gap-3 px-6 py-3 bg-white text-gray-700 rounded-2xl shadow-sm border border-gray-100 hover:bg-gray-50 transition-all font-black text-sm"
        >
          <ChevronLeft className="w-5 h-5" />
          Back
        </button>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/60">
          <h3 className="text-lg font-bold text-gray-900">Counsellor Profile</h3>
          <p className="text-sm text-gray-500">Only account creation fields are shown below.</p>
        </div>

        <div className="p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4">
            <div className="bg-gray-50 border border-gray-200 rounded-2xl p-6 h-full">
              <div className="w-24 h-24 rounded-full bg-violet-100 text-violet-600 flex items-center justify-center mx-auto">
                <UserCircle2 className="w-14 h-14" />
              </div>
              <div className="text-center mt-4">
                <h2 className="text-xl font-bold text-gray-900">
                  {counsellorData?.firstName} {counsellorData?.lastName}
                </h2>
                <p className="text-sm text-violet-700 font-semibold mt-1">{counsellorData?.designation || "Not Provided"}</p>
              </div>

              <div className="mt-6 space-y-3">
                <div className="flex items-center gap-3 text-sm text-gray-700">
                  <Mail className="w-4 h-4 text-violet-600" />
                  <span className="truncate">{counsellorData?.email}</span>
                </div>
                <div className="flex items-center gap-3 text-sm text-gray-700">
                  <Phone className="w-4 h-4 text-violet-600" />
                  <span>{counsellorData?.phone || "Not Provided"}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <ProfileField label="First Name" value={counsellorData?.firstName} />
              <ProfileField label="Last Name" value={counsellorData?.lastName} />
              <ProfileField label="Email" value={counsellorData?.email} />
              <ProfileField label="Phone" value={counsellorData?.phone} mono />
              <ProfileField label="Position" value={counsellorData?.designation} />
              <ProfileField label="Branch" value={counsellorData?.companyName} />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-start gap-2">
              <Lock className="w-4 h-4 mt-0.5" />
              <span>Password is hidden for security. Use <b>Change Password</b> to update it.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CounsellorProfile;
