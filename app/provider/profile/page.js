"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  MapPin,
  Map,
  Clock,
  CheckCircle2,
  Plus,
  X,
  Wrench,
  Check,
  AlertCircle,
  AlertTriangle,
  Star,
  Briefcase,
  Smartphone,
  Sliders,
  LogOut,
  Save,
  Loader2,
  ArrowLeft,
  Upload,
  User,
  ExternalLink,
  Sparkles,
  Lock,
  FileCheck2,
  Shield,
  Camera,
} from "lucide-react";
import {
  fetchUserProfileMe,
  fetchProviderDashboard,
  updateProviderProfile,
  updateProviderAvailability,
  updateProviderSmartphone,
  updateProviderWorkingRadius,
  removeProviderSkill,
  uploadProfilePhotoToCloudinary,
  getAccessToken,
  clearAuthSession,
} from "@/lib/api";
import { restoreAuthSession, isTokenExpired } from "@/lib/auth";
import { useLanguage } from "@/lib/LanguageContext";
import { useToast } from "@/lib/ToastContext";
import GoogleMapPickerModal from "@/components/GoogleMapPickerModal";
import NidVerificationModal from "@/components/provider/NidVerificationModal";
import AddSkillsModal from "@/components/provider/AddSkillsModal";

export default function ProviderProfilePage() {
  const router = useRouter();
  const { language, t } = useLanguage();
  const p = t.profile;
  const c = t.common;
  const d = t.dashboard;

  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUpdatingSmartphone, setIsUpdatingSmartphone] = useState(false);
  const [isUpdatingRadius, setIsUpdatingRadius] = useState(false);
  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState(false);

  // User Profile & Dashboard Data
  const [userData, setUserData] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);

  // Profile Photo Upload State (Direct Cloudinary Upload)
  const [photoPreview, setPhotoPreview] = useState(null);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState("");
  const [uploadedPhotoPublicId, setUploadedPhotoPublicId] = useState("");
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const fileInputRef = useRef(null);

  // Editable Form Fields
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    base_address: "",
    latitude: 23.8103,
    longitude: 90.4125,
    has_smartphone: true,
    is_available: true,
    working_radius_km: 3,
  });

  // Track initial snapshot and dirty states to only send changed fields in PATCH
  const [initialData, setInitialData] = useState(null);
  const initialDataRef = useRef(null);
  const [isLocationDirty, setIsLocationDirty] = useState(false);

  useEffect(() => {
    initialDataRef.current = initialData;
  }, [initialData]);

  // Modals
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const [isNidModalOpen, setIsNidModalOpen] = useState(false);
  const [isSkillsModalOpen, setIsSkillsModalOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Global Toast Feedback
  const { showToast } = useToast();

  // 1. Initial Auth Token Retrieval & clean legacy session artifacts
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("user_name_bn");
      localStorage.removeItem("user_name_en");
      localStorage.removeItem("user_name");
      localStorage.removeItem("user_phone");
    }
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      restoreAuthSession();
      const savedToken = getAccessToken();
      if (savedToken && isTokenExpired(savedToken)) {
        clearAuthSession();
        setToken(null);
        setIsLoading(false);
      } else {
        setToken(savedToken);
        if (!savedToken) {
          setIsLoading(false);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // 2. Fetch Profile from /api/v1/users/me & /api/v1/provider/dashboard
  const loadProfileData = useCallback(async () => {
    if (!token) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);

    try {
      // Fetch /users/me
      const me = await fetchUserProfileMe(token, language);
      setUserData(me);

      if (me) {
        const initialProfile = {
          name: me.name || "",
          phone: me.phone || "",
          base_address: me.base_address || "",
          latitude: me.latitude || 23.8103,
          longitude: me.longitude || 90.4125,
          has_smartphone: Boolean(me.has_smartphone),
          is_available: Boolean(me.is_available),
          working_radius_km: Number(me.working_radius_km) || 3,
        };
        setFormData(initialProfile);
        setInitialData(initialProfile);
        setIsLocationDirty(false);

        if (me.photo_url) {
          setPhotoPreview(me.photo_url);
        }
      }

      // Fetch /provider/dashboard
      const dash = await fetchProviderDashboard(token, language);
      setDashboardData(dash);
    } catch (err) {
      console.error("Failed to load profile data:", err);
      showToast(err.message || "Failed to load profile data", "error");
    } finally {
      setIsLoading(false);
    }
  }, [token, language, showToast]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        loadProfileData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token, loadProfileData]);

  // Determine localized name strictly from live authenticated user data (no stale localStorage pollution)
  const getLocalizedName = useCallback(() => {
    if (userData?.name) {
      return userData.name;
    }
    return language === "bn" ? "সেবাদাতা" : "Service Provider";
  }, [language, userData]);

  // Sync localized name to formData only on initial load or when live userData updates
  useEffect(() => {
    if (!userData?.name) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setFormData((prev) => {
        // Don't overwrite if user has actively modified the name
        if (initialDataRef.current && prev.name !== initialDataRef.current.name) {
          return prev;
        }
        return {
          ...prev,
          name: userData.name,
        };
      });
      setInitialData((prev) => (prev ? { ...prev, name: userData.name } : null));
    });
    return () => {
      cancelled = true;
    };
  }, [userData]);

  // Handle Location from Google Maps
  const handleLocationConfirmed = ({ lat, lng, address }) => {
    setFormData((prev) => ({
      ...prev,
      latitude: lat,
      longitude: lng,
      base_address: address || prev.base_address,
    }));
    setIsLocationDirty(true);
    setIsMapModalOpen(false);
    showToast(
      language === "bn"
        ? "ম্যাপ থেকে অবস্থান সফলভাবে শনাক্ত হয়েছে!"
        : "Location updated from map!"
    );
  };

  // Handle Profile Photo Selection & Instant Cloudinary Upload
  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast(
        language === "bn"
          ? "অনুগ্রহ করে শুধু ছবি ফাইল (JPG, PNG, WebP) নির্বাচন করুন।"
          : "Please select a valid image file (JPG, PNG, WebP).",
        "error"
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast(
        language === "bn"
          ? "ছবির সাইজ সর্বোচ্চ ৫ মেগাবাইট হতে পারবে।"
          : "Image size must be less than 5MB.",
        "error"
      );
      return;
    }

    setIsUploadingPhoto(true);

    try {
      // Check latest verification status from backend before uploading to Cloudinary
      const latestMe = token ? await fetchUserProfileMe(token, language) : userData;
      if (latestMe) {
        setUserData(latestMe);
      }
      const latestVerificationStatus =
        latestMe?.verification_status || userData?.verification_status || "not_initiated";

      if (latestVerificationStatus === "approved" || latestVerificationStatus === "pending") {
        showToast(
          language === "bn"
            ? "যাচাইকরণ লক হয়েছে। আপডেট করা যায়নি।"
            : "Verification is locked. Can not update.",
          "error"
        );
        return;
      }

      // Set immediate preview only after backend status check passes
      const localUrl = URL.createObjectURL(file);
      setPhotoPreview(localUrl);

      const uploadRes = await uploadProfilePhotoToCloudinary(file);
      if (uploadRes?.secure_url) {
        setUploadedPhotoUrl(uploadRes.secure_url);
        setUploadedPhotoPublicId(uploadRes.public_id || "");
        showToast(
          p.photoUploadedSuccess ||
          (language === "bn"
            ? "প্রোফাইল ছবি সফলভাবে আপলোড হয়েছে! পরিবর্তন প্রয়োগ করতে 'সংরক্ষণ করুন' বাটনে চাপ দিন।"
            : "Profile photo uploaded! Click 'Save Changes' to update your profile."),
          "success"
        );
      }
    } catch (err) {
      console.error("Cloudinary upload failed:", err);
      showToast(
        err.message ||
        (language === "bn"
          ? "ক্লাউডিনারিতে ছবি আপলোড ব্যর্থ হয়েছে।"
          : "Failed to upload photo to Cloudinary."),
        "error"
      );
      // Revert preview back to existing photo
      setPhotoPreview(userData?.photo_url || null);
      setUploadedPhotoUrl("");
      setUploadedPhotoPublicId("");
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Handle Smartphone Status Toggle -> PATCH /api/v1/provider/me/update_profile { has_smartphone }
  const handleSmartphoneChange = async (nextValue) => {
    if (!token || isUpdatingSmartphone) return;
    const prevValue = Boolean(formData.has_smartphone);
    if (prevValue === Boolean(nextValue)) return;

    setFormData((prev) => ({ ...prev, has_smartphone: Boolean(nextValue) }));
    setIsUpdatingSmartphone(true);

    try {
      const res = await updateProviderSmartphone(Boolean(nextValue), token, language);
      setInitialData((prev) =>
        prev ? { ...prev, has_smartphone: Boolean(nextValue) } : prev
      );
      showToast(
        res?.message ||
        (language === "bn"
          ? "স্মার্টফোনের তথ্য সফলভাবে আপডেট হয়েছে!"
          : "Smartphone status updated successfully!"),
        "success"
      );
    } catch (err) {
      console.error("Failed to update smartphone status:", err);
      setFormData((prev) => ({ ...prev, has_smartphone: prevValue }));
      showToast(
        err?.message ||
        (language === "bn"
          ? "স্মার্টফোনের তথ্য আপডেট ব্যর্থ হয়েছে।"
          : "Failed to update smartphone status."),
        "error"
      );
    } finally {
      setIsUpdatingSmartphone(false);
    }
  };

  // Handle Working Radius Slider -> PATCH /api/v1/provider/me/update_profile { working_radius_km }
  const handleRadiusChange = async (newVal) => {
    if (!token || isUpdatingRadius) return;
    const previous = initialData?.working_radius_km ?? formData.working_radius_km;
    const clamped = Math.min(Math.max(Number(newVal), 1), 5);
    if (Number(previous) === clamped) return;

    setFormData((prev) => ({ ...prev, working_radius_km: clamped }));
    setIsUpdatingRadius(true);

    try {
      await updateProviderWorkingRadius(clamped, token, language);
      setInitialData((prev) =>
        prev ? { ...prev, working_radius_km: clamped } : prev
      );
      showToast(
        language === "bn"
          ? `কাজের পরিধি ${clamped.toLocaleString("bn-BD")} কিমিতে আপডেট করা হয়েছে`
          : `Working radius updated to ${clamped} KM`
      );
    } catch (err) {
      console.warn("Radius update response:", err?.message || err);
      setFormData((prev) => ({ ...prev, working_radius_km: previous }));
      showToast(err.message || "Radius update limit reached", "error");
    } finally {
      setIsUpdatingRadius(false);
    }
  };

  // Handle Form Submission -> PATCH /api/v1/provider/me/update_profile
  // ONLY sends changed (dirty) fields so location 7-day limit errors are avoided
  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!token) return;

    if (isUploadingPhoto) {
      showToast(
        p.photoUploadingWait ||
        (language === "bn"
          ? "অনুগ্রহ করে অপেক্ষা করুন, ছবি এখনও ক্লাউডিনারিতে আপলোড হচ্ছে..."
          : "Please wait, photo is still uploading to Cloudinary..."),
        "warning"
      );
      return;
    }

    const payload = {};

    // 1. Profile Photo (ONLY if newly uploaded to Cloudinary)
    if (uploadedPhotoUrl) {
      payload.photo_url = uploadedPhotoUrl;
    }
    if (uploadedPhotoPublicId) {
      payload.photo_public_id = uploadedPhotoPublicId;
    }

    // 2. Name (ONLY if edited)
    const trimmedName = (formData.name || "").trim();
    const initialName = (initialData?.name || "").trim();
    if (trimmedName && trimmedName !== initialName) {
      const isBengali = /[\u0980-\u09FF]/.test(trimmedName) || language === "bn";
      if (isBengali) {
        payload.name_bn = trimmedName;
      } else {
        payload.name_en = trimmedName;
      }
      payload.name = trimmedName;
    }

    // 3. Location fields (ONLY if user explicitly picked or edited location)
    if (isLocationDirty) {
      if (!formData.base_address || formData.base_address.trim().length < 5) {
        showToast(
          language === "bn"
            ? "ঠিকানা কমপক্ষে ৫ অক্ষরের হতে হবে।"
            : "Base address must be at least 5 characters.",
          "error"
        );
        return;
      }
      payload.base_address = formData.base_address.trim();
      if (
        formData.latitude != null &&
        formData.longitude != null &&
        formData.latitude !== 0 &&
        formData.longitude !== 0
      ) {
        payload.latitude = Number(formData.latitude);
        payload.longitude = Number(formData.longitude);
      }
    }

    // 4. Working radius (ONLY if changed)
    if (
      initialData &&
      Number(formData.working_radius_km) !== Number(initialData.working_radius_km)
    ) {
      payload.working_radius_km = Number(formData.working_radius_km);
    }

    // 5. Smartphone (ONLY if changed)
    if (
      initialData &&
      Boolean(formData.has_smartphone) !== Boolean(initialData.has_smartphone)
    ) {
      payload.has_smartphone = Boolean(formData.has_smartphone);
    }

    // 6. Availability (ONLY if changed)
    if (
      initialData &&
      Boolean(formData.is_available) !== Boolean(initialData.is_available)
    ) {
      payload.is_available = Boolean(formData.is_available);
    }

    // If no changes made, do not hit backend
    if (Object.keys(payload).length === 0) {
      showToast(
        language === "bn"
          ? "সংরক্ষণ করার মতো কোনো পরিবর্তন পাওয়া যায়নি।"
          : "No changes detected to save.",
        "info"
      );
      return;
    }

    setIsSaving(true);

    try {
      const res = await updateProviderProfile(payload, token, language);
      const successMsg =
        res?.message ||
        p?.successSaved ||
        (language === "bn"
          ? "প্রোফাইল তথ্য সফলভাবে আপডেট হয়েছে!"
          : "Profile details updated successfully!");
      showToast(successMsg, "success");

      setUploadedPhotoUrl("");
      setUploadedPhotoPublicId("");
      setIsLocationDirty(false);

      await loadProfileData();
    } catch (err) {
      console.warn("Update profile response:", err);
      const errorMsg =
        err?.message ||
        (language === "bn"
          ? "প্রোফাইল আপডেট ব্যর্থ হয়েছে।"
          : "Failed to update profile.");
      showToast(errorMsg, "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Share Profile
  const handleShareProfile = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      showToast(p.linkCopied);
    }
  };

  // Handle Remove Skill -> DELETE /api/v1/provider/me/remove_skill?skill_id={id}
  const handleRemoveSkill = async (skillId) => {
    try {
      await removeProviderSkill(skillId, token, language);
      showToast(d.skillRemoved);
      const dash = await fetchProviderDashboard(token, language);
      setDashboardData(dash);
    } catch (err) {
      console.error("Failed to remove skill:", err);
      showToast(err.message || "Failed to remove skill", "error");
    }
  };

  // Handle Toggle Availability -> PATCH /api/v1/provider/me/update_profile { is_available }
  const handleToggleAvailability = async () => {
    if (isUpdatingAvailability || !token) return;
    const previous = Boolean(formData.is_available);
    const nextVal = !previous;
    setFormData((prev) => ({ ...prev, is_available: nextVal }));
    setIsUpdatingAvailability(true);
    try {
      await updateProviderAvailability(nextVal, token, language);
      setInitialData((prev) =>
        prev ? { ...prev, is_available: nextVal } : prev
      );
      setUserData((prev) =>
        prev ? { ...prev, is_available: nextVal } : prev
      );
      showToast(nextVal ? d.statusAvailable : d.statusBusy);
    } catch (err) {
      console.error("Availability update failed:", err);
      setFormData((prev) => ({ ...prev, is_available: previous }));
      showToast(
        err.message ||
          (language === "bn"
            ? "স্ট্যাটাস আপডেট ব্যর্থ হয়েছে।"
            : "Failed to update availability."),
        "error"
      );
    } finally {
      setIsUpdatingAvailability(false);
    }
  };

  // Handle Logout (clear access_token & refresh_token from storage)
  const handleLogout = () => {
    clearAuthSession();
    showToast(
      language === "bn"
        ? "সফলভাবে লগআউট সম্পন্ন হয়েছে।"
        : "Logged out successfully."
    );
    setTimeout(() => {
      router.push("/login");
    }, 300);
  };

  // If not logged in, prompt to log in
  if (!isLoading && !token) {
    return (
      <div className="min-h-screen bg-[#F1F5F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 text-center shadow-xl border border-slate-200">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-[#00695C] mb-4">
            <User size={32} />
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2">
            {language === "bn"
              ? "প্রোফাইলে প্রবেশের জন্য লগইন করুন"
              : "Provider Login Required"}
          </h2>
          <p className="text-xs text-slate-500 mb-6">
            {language === "bn"
              ? "আপনার সেবাদাতা প্রোফাইল দেখতে এবং তথ্য পরিবর্তন করতে লগইন করুন।"
              : "Please sign in to view and update your service provider profile."}
          </p>
          <Link
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-xl bg-[#00695C] py-3 text-sm font-bold text-white shadow-md shadow-[#00695C]/25 hover:bg-[#005247] transition-all"
          >
            {t.auth?.tabLogin || (language === "bn" ? "লগইন করুন" : "Log In")}
          </Link>
        </div>
      </div>
    );
  }

  // Show loader while profile data is loading
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F1F5F5] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 size={32} className="animate-spin text-[#00695C]" />
          <span className="text-xs font-medium">{c.loading}</span>
        </div>
      </div>
    );
  }

  const verificationStatus = userData?.verification_status || "not_initiated";
  const verificationLevel = userData?.verification_level || "basic";
  // Match backend rule: profile photo is only locked once verification is approved
  const isPhotoLocked = verificationStatus === "approved";

  return (
    <div className="min-h-screen bg-[#F1F5F5] pb-24 pt-6 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
      {/* Back to Dashboard Navigation */}
      <div className="mb-4 flex items-center justify-between">
        <Link
          href="/provider/home"
          className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-xs"
        >
          <ArrowLeft size={14} className="text-[#00695C]" />
          <span>{p.backToDashboard}</span>
        </Link>

        {/* Top Logout Button */}
        <button
          type="button"
          onClick={() => setShowLogoutConfirm(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-xs font-bold text-red-600 hover:bg-red-100/80 transition-all cursor-pointer shadow-xs"
        >
          <LogOut size={14} />
          <span>{p.logoutBtn}</span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* 1. TOP HERO PROFILE HEADER CARD                                 */}
      {/* ============================================================== */}
      <section className="mb-6 overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          {/* Left: Avatar & Meta */}
          <div className="flex items-center gap-4 sm:gap-5">
            {/* Hidden Input for Image Upload */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handlePhotoChange}
              accept="image/*"
              disabled={isPhotoLocked || isUploadingPhoto}
              className="hidden"
            />

            {/* Profile Avatar (clickable to upload only when not locked by verification) */}
            <div className="relative group shrink-0">
              <div
                onClick={() => !isPhotoLocked && !isUploadingPhoto && fileInputRef.current?.click()}
                title={
                  isPhotoLocked
                    ? undefined
                    : language === "bn"
                      ? "প্রোফাইল ছবি পরিবর্তন করতে ক্লিক করুন"
                      : "Click to change profile photo"
                }
                className={`relative h-20 w-20 sm:h-24 sm:w-24 rounded-2xl overflow-hidden border-2 ${uploadedPhotoUrl
                  ? "border-amber-400 ring-4 ring-amber-100"
                  : "border-emerald-600/30 shadow-md"
                  } bg-slate-100 ${isPhotoLocked || isUploadingPhoto ? "cursor-default" : "cursor-pointer hover:scale-[1.02]"} transition-all duration-200 shadow-sm`}
              >
                {photoPreview ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={photoPreview}
                    alt={getLocalizedName()}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div suppressHydrationWarning className="h-full w-full bg-gradient-to-tr from-[#00695C] to-emerald-400 flex items-center justify-center text-white text-2xl font-black shadow-md">
                    {getLocalizedName() ? getLocalizedName().charAt(0) : "P"}
                  </div>
                )}

                {/* Uploading Spinner Overlay */}
                {isUploadingPhoto ? (
                  <div className="absolute inset-0 bg-slate-900/75 backdrop-blur-xs flex flex-col items-center justify-center text-white z-20">
                    <Loader2 size={22} className="animate-spin text-white" />
                  </div>
                ) : !isPhotoLocked ? (
                  /* Hover overlay on desktop */
                  <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white z-10">
                    <Camera size={20} className="mb-0.5" />
                    <span className="text-[10px] font-bold">
                      {language === "bn" ? "পরিবর্তন" : "Change"}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Camera Trigger Action Pill (Bottom Left Badge) */}
              {!isPhotoLocked && (
                <button
                  type="button"
                  disabled={isUploadingPhoto}
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  title={language === "bn" ? "ছবি নির্বাচন করুন" : "Pick new photo"}
                  className="absolute -bottom-1 -left-1 flex h-7 w-7 items-center justify-center rounded-xl bg-white text-slate-700 shadow-md border border-slate-200 hover:bg-slate-50 hover:text-[#00695C] transition-all cursor-pointer disabled:cursor-not-allowed z-20"
                >
                  <Camera size={14} className="text-[#00695C]" />
                </button>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 suppressHydrationWarning className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                  {getLocalizedName()}
                </h1>

                {/* Verification Status Badge */}
                {verificationStatus === "approved" || verificationLevel === "verified" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#00695C] border border-emerald-200">
                    <ShieldCheck size={13} />
                    <span>{p.verifiedProvider}</span>
                  </span>
                ) : verificationStatus === "pending" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 border border-amber-200">
                    <Clock size={13} />
                    <span>{p.pendingProvider}</span>
                  </span>
                ) : verificationStatus === "rejected" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-700 border border-red-200">
                    <AlertTriangle size={13} />
                    <span>{p.rejectedProvider}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                    <span>{p.basicProvider}</span>
                  </span>
                )}
              </div>

              {/* Unsaved uploaded photo status message */}
              {uploadedPhotoUrl && (
                <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg w-fit">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                  <span>
                    {language === "bn"
                      ? "নতুন ছবি আপলোড হয়েছে। প্রোফাইল আপডেট করতে নিচে 'পরিবর্তন সংরক্ষণ করুন' বাটনে চাপ দিন।"
                      : "Photo uploaded! Click 'Save Changes' below to update profile."}
                  </span>
                </div>
              )}

              {userData?.base_address && (
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
                  <span className="flex items-center gap-1 text-slate-700">
                    <MapPin size={13} className="text-[#00695C]" />
                    <span>{userData.base_address}</span>
                  </span>
                </div>
              )}

              {userData?.phone && (
                <div className="mt-1.5 text-xs font-mono text-slate-600 font-medium">
                  {userData.phone}
                </div>
              )}
            </div>
          </div>

          {/* Right: Availability Toggle */}
          <button
            type="button"
            onClick={handleToggleAvailability}
            disabled={isUpdatingAvailability}
            aria-pressed={Boolean(formData.is_available)}
            className={`inline-flex items-center gap-3 self-start sm:self-auto rounded-2xl border px-4 py-2.5 text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
              formData.is_available
                ? "border-emerald-200 bg-emerald-50/80 text-[#00695C] hover:bg-emerald-100/80"
                : "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200/80"
            }`}
          >
            {isUpdatingAvailability ? (
              <Loader2 size={14} className="animate-spin shrink-0" />
            ) : (
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  formData.is_available ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                }`}
              />
            )}
            <span>{formData.is_available ? d.statusAvailable : d.statusBusy}</span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                formData.is_available ? "bg-[#00695C]" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  formData.is_available ? "translate-x-4" : "translate-x-1"
                }`}
              />
            </span>
          </button>
        </div>
      </section>

      {/* ============================================================== */}
      {/* 2. STATS & SUMMARY OVERVIEW                                    */}
      {/* ============================================================== */}
      <div className="mb-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Rating */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
            <Star size={20} fill="currentColor" />
          </div>
          <div>
            <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {p.ratingLabel}
            </span>
            <div className="flex items-center gap-1">
              <span className="text-xl font-black text-slate-900">
                {userData?.average_rating != null
                  ? Number(userData.average_rating).toFixed(1)
                  : "5.0"}
              </span>
              <span className="text-xs text-slate-400">/ 5.0</span>
            </div>
          </div>
        </div>

        {/* Jobs Completed */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#00695C]">
            <Briefcase size={20} />
          </div>
          <div>
            <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {p.jobsDoneLabel}
            </span>
            <span className="text-xl font-black text-slate-900">
              {language === "bn"
                ? (dashboardData?.total_jobs_done ?? 0).toLocaleString("bn-BD")
                : (dashboardData?.total_jobs_done ?? 0)}
            </span>
          </div>
        </div>

        {/* Working Radius */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <Sliders size={20} />
          </div>
          <div>
            <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {p.workRadius}
            </span>
            <span className="text-xl font-black text-slate-900">
              {language === "bn"
                ? `${(formData.working_radius_km || 3).toLocaleString("bn-BD")} কিমি`
                : `${formData.working_radius_km || 3} KM`}
            </span>
          </div>
        </div>
      </div>

      {/* AI Performance Summary if available */}
      {userData?.ai_review_summary && (
        <section className="mb-6 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/70 to-white p-4 sm:p-5 shadow-xs flex items-start gap-3.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00695C] text-white shrink-0 shadow-sm">
            <Sparkles size={16} />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#00695C] uppercase tracking-wider">
              {d.aiSummary}
            </h3>
            <p className="mt-0.5 text-xs text-slate-700 leading-relaxed">
              {userData.ai_review_summary}
            </p>
          </div>
        </section>
      )}

      {/* ============================================================== */}
      {/* 3. PROFILE SETTINGS FORM                                       */}
      {/* (PATCH /api/v1/provider/me/update_profile)                      */}
      {/* ============================================================== */}
      <form onSubmit={handleProfileSave} className="space-y-6">
        {/* Personal & Account Info */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <div className="h-5 w-1 rounded-full bg-[#00695C]" />
            <h2 className="text-base font-bold text-slate-900">
              {p.personalInfoTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {p.fullName}
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder={p.fullName}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 font-semibold focus:border-[#00695C] focus:outline-none focus:ring-2 focus:ring-[#00695C]/20 transition-all"
              />
              <span className="mt-1 block text-[11px] text-slate-400">
                {language === "bn"
                  ? "নাম পরিবর্তন করতে পারেন (সংরক্ষণ বাটনে চাপলে কার্যকর হবে)।"
                  : "Edit your displayed provider name."}
              </span>
            </div>

            {/* Mobile Phone Number */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {p.phone}
              </label>
              <input
                type="text"
                disabled
                value={formData.phone}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs sm:text-sm text-slate-600 font-mono font-semibold cursor-not-allowed"
              />
              <span className="mt-1 block text-[11px] text-slate-400">
                {language === "bn"
                  ? "আপনার একাউন্টের অফিসিয়াল যোগাযোগের নম্বর।"
                  : "Your official primary contact and login number."}
              </span>
            </div>
          </div>
        </section>

        {/* Work & Location Preferences */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <div className="h-5 w-1 rounded-full bg-[#00695C]" />
            <h2 className="text-base font-bold text-slate-900">
              {p.workSettingsTitle}
            </h2>
          </div>

          {/* Base Address with Map Pin Picker (Registration Style) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {p.baseAddress || (language === "bn" ? "কর্মস্থলের ঠিকানা বা এলাকা" : "Base Address or Area")}
              <span className="text-rose-500 ml-0.5">*</span>
            </label>

            <div className="flex items-center gap-2">
              {/* Search Input Box */}
              <div className="relative flex-1">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <MapPin size={18} className="text-[#00695C]" />
                </div>
                <input
                  type="text"
                  value={formData.base_address}
                  onChange={(e) => {
                    setFormData((prev) => ({
                      ...prev,
                      base_address: e.target.value,
                    }));
                    setIsLocationDirty(true);
                  }}
                  placeholder={
                    p.baseAddressPlaceholder ||
                    (language === "bn"
                      ? "ঠিকানা লিখুন অথবা পাশের ম্যাপ আইকনে ক্লিক করে পিন করুন..."
                      : "Enter address or click map icon to pin location...")
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00695C] focus:outline-none focus:ring-2 focus:ring-[#00695C]/20 transition-all font-medium"
                />
              </div>

              {/* Map Icon Button to Open Google Maps */}
              <button
                type="button"
                onClick={() => setIsMapModalOpen(true)}
                title={language === "bn" ? "গুগল ম্যাপে লোকেশন পিন করুন" : "Pin location on Google Maps"}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#00695C] hover:bg-[#00574C] text-white text-xs sm:text-sm font-bold shadow-md shadow-[#00695C]/20 transition-all cursor-pointer shrink-0"
              >
                <Map size={18} />
                <span className="hidden sm:inline">
                  {language === "bn" ? "ম্যাপে পিন করুন" : "Pick on Map"}
                </span>
              </button>
            </div>

            {/* Selected Location Confirmation Card */}
            {formData.base_address && (
              <div
                className={`p-3.5 rounded-xl bg-white border ${isLocationDirty
                  ? "border-amber-300 ring-2 ring-amber-100"
                  : "border-emerald-200"
                  } flex items-start gap-3 shadow-2xs mt-2.5`}
              >
                <div
                  className={`w-8 h-8 rounded-lg ${isLocationDirty
                    ? "bg-amber-100 text-amber-700"
                    : "bg-emerald-100 text-[#00695C]"
                    } flex items-center justify-center shrink-0 mt-0.5`}
                >
                  <CheckCircle2 size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      {language === "bn" ? "নির্ধারিত অবস্থান" : "Confirmed Location"}
                    </p>
                    {isLocationDirty && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                        {language === "bn" ? "পরিবর্তিত অবস্থান" : "Modified"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-slate-800 leading-snug break-words">
                    {formData.base_address}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Smartphone Radio */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 flex items-center justify-between">
            <div>
              <span className="block text-xs font-bold text-slate-800">
                {p.hasSmartphone}
              </span>
              <span className="text-[11px] text-slate-500">
                {formData.has_smartphone ? c.yes : c.no}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isUpdatingSmartphone}
                onClick={() => handleSmartphoneChange(true)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${formData.has_smartphone
                  ? "bg-[#00695C] text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600"
                  }`}
              >
                {c.yes}
              </button>
              <button
                type="button"
                disabled={isUpdatingSmartphone}
                onClick={() => handleSmartphoneChange(false)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${!formData.has_smartphone
                  ? "bg-[#00695C] text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600"
                  }`}
              >
                {c.no}
              </button>
            </div>
          </div>

          {/* Working Radius Slider (1 to 5 KM) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <Sliders size={14} className="text-[#00695C]" />
                {p.workRadius}
              </span>
              <span className="font-black text-[#00695C] bg-white px-2.5 py-0.5 rounded-full border border-emerald-200 shadow-xs">
                {language === "bn"
                  ? `${(formData.working_radius_km || 3).toLocaleString("bn-BD")} কিমি`
                  : `${formData.working_radius_km || 3} KM`}
              </span>
            </div>

            <input
              type="range"
              min="1"
              max="5"
              step="1"
              value={formData.working_radius_km}
              disabled={isUpdatingRadius}
              onChange={(e) => handleRadiusChange(e.target.value)}
              className="w-full accent-[#00695C] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            />

            <div className="flex justify-between text-[11px] text-slate-400 font-medium">
              <span>{language === "bn" ? "১ কিমি" : "1 KM"}</span>
              <span>{language === "bn" ? "৩ কিমি" : "3 KM"}</span>
              <span>{language === "bn" ? "৫ কিমি" : "5 KM"}</span>
            </div>
          </div>
        </section>

        {/* Submit Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-[#00695C] px-8 py-3 text-xs sm:text-sm font-bold text-white shadow-md shadow-[#00695C]/25 hover:bg-[#005247] transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>{p.saving}</span>
              </>
            ) : (
              <>
                <Save size={16} />
                <span>{p.saveChanges}</span>
              </>
            )}
          </button>
        </div>

        {/* NID Verification Status Box & Uploaded Images Display */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                {p.nidStatusTitle}
              </span>
              {verificationStatus === "approved" ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#00695C] border border-emerald-200">
                    <ShieldCheck size={14} />
                    <span>{p.nidVerified}</span>
                  </span>
                </div>
              ) : verificationStatus === "pending" ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 border border-amber-200">
                    <Clock size={14} />
                    <span>{p.nidPending}</span>
                  </span>
                </div>
              ) : verificationStatus === "rejected" ? (
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700 border border-red-200">
                    <AlertTriangle size={14} />
                    <span>{p.nidRejected}</span>
                  </span>
                </div>
              ) : null}
            </div>

            {/* Action: hide Change NID after approval or while under review (pending) */}
            {verificationStatus !== "approved" &&
              verificationStatus !== "pending" &&
              (userData?.nid_url_front || userData?.nid_url_back) && (
                <div>
                  <button
                    type="button"
                    onClick={() => setIsNidModalOpen(true)}
                    className="rounded-xl bg-[#00695C] hover:bg-[#005247] text-white px-4 py-2 text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload size={14} />
                    <span>
                      {language === "bn" ? "এনআইডি পরিবর্তন করুন" : "Change NID"}
                    </span>
                  </button>
                </div>
              )}
          </div>

          {/* Rejection notice if rejected */}
          {verificationStatus === "rejected" && userData?.verification_rejection_reason && (
            <div className="rounded-2xl border border-red-200 bg-red-50/80 p-3.5 text-xs text-red-800 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold">{d.rejectionReasonLabel} </strong>
                <span>{userData.verification_rejection_reason}</span>
              </div>
            </div>
          )}

          {/* Uploaded NID Photos Preview */}
          {userData?.nid_url_front || userData?.nid_url_back ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {/* Front Side Photo */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <FileCheck2 size={14} className="text-[#00695C]" />
                    <span>{language === "bn" ? "এনআইডি সামনের পিঠ" : "NID Front Side"}</span>
                  </span>
                  {verificationStatus === "approved" && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-200/80 px-2 py-0.5 rounded-md">
                      <Lock size={10} />
                      {language === "bn" ? "লক" : "Locked"}
                    </span>
                  )}
                </div>
                <div className="h-44 sm:h-48 w-full rounded-xl overflow-hidden bg-white border border-slate-200 flex items-center justify-center p-1.5 shadow-2xs">
                  {userData.nid_url_front ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={userData.nid_url_front}
                      alt="NID Front"
                      className="h-full w-full object-contain rounded-lg"
                    />
                  ) : (
                    <span className="text-xs text-slate-400 italic">
                      {language === "bn" ? "ছবি নেই" : "No image"}
                    </span>
                  )}
                </div>
              </div>

              {/* Back Side Photo */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <FileCheck2 size={14} className="text-[#00695C]" />
                    <span>{language === "bn" ? "এনআইডি পেছনের পিঠ" : "NID Back Side"}</span>
                  </span>
                  {verificationStatus === "approved" && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-200/80 px-2 py-0.5 rounded-md">
                      <Lock size={10} />
                      {language === "bn" ? "লক" : "Locked"}
                    </span>
                  )}
                </div>
                <div className="h-44 sm:h-48 w-full rounded-xl overflow-hidden bg-white border border-slate-200 flex items-center justify-center p-1.5 shadow-2xs">
                  {userData.nid_url_back ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={userData.nid_url_back}
                      alt="NID Back"
                      className="h-full w-full object-contain rounded-lg"
                    />
                  ) : (
                    <span className="text-xs text-slate-400 italic">
                      {language === "bn" ? "ছবি নেই" : "No image"}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-2xl shadow-xs border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/logo.png"
                    alt="Nirbhor Logo"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    {language === "bn" ? "কোনো এনআইডি আপলোড করা হয়নি" : "No National ID Uploaded Yet"}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {language === "bn"
                      ? "ভেরিফায়েড ব্যাজ ও গ্রাহকদের কাছ থেকে কাজের রিকোয়েস্ট পেতে জাতীয় পরিচয়পত্রের উভয় পিঠ জমা দিন।"
                      : "Upload both sides of your National ID (NID) to verify your account and receive bookings."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNidModalOpen(true)}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00695C] hover:bg-[#005247] px-4 py-2.5 text-xs font-bold text-white transition-all shadow-sm cursor-pointer"
              >
                <Upload size={14} />
                <span>{language === "bn" ? "এনআইডি জমা দিন" : "Upload NID"}</span>
              </button>
            </div>
          )}
        </section>

        {/* Active Skills Overview */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {d.skillsList}
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">
                {language === "bn"
                  ? (dashboardData?.skills?.length ?? 0).toLocaleString("bn-BD")
                  : (dashboardData?.skills?.length ?? 0)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsSkillsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-[#00695C] border border-emerald-200 hover:bg-[#00695C] hover:text-white transition-all shadow-xs cursor-pointer"
            >
              <Plus size={14} />
              <span>{d.addSkill}</span>
            </button>
          </div>

          {dashboardData?.skills && dashboardData.skills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {dashboardData.skills.map((skill) => (
                <div
                  key={skill.id}
                  className="group flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-all hover:border-emerald-300 hover:bg-emerald-50/30"
                >
                  <Wrench size={13} className="text-[#00695C]" />
                  <span>{skill.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSkill(skill.id)}
                    title={c.cancel}
                    className="text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">{d.noSkillsYet}</p>
          )}
        </section>
      </form>

      {/* ============================================================== */}
      {/* 4. MODALS & CONFIRM DIALOGS                                    */}
      {/* ============================================================== */}

      {/* Google Map Picker Modal */}
      <GoogleMapPickerModal
        isOpen={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        initialLat={formData.latitude}
        initialLng={formData.longitude}
        initialAddress={formData.base_address}
        onConfirmLocation={handleLocationConfirmed}
        language={language}
      />

      {/* NID Verification Modal */}
      <NidVerificationModal
        isOpen={isNidModalOpen}
        onClose={() => setIsNidModalOpen(false)}
        onSuccess={() => {
          showToast(d.nidSubmittedSuccess);
          loadProfileData();
        }}
        userMeData={userData}
        token={token}
      />

      {/* Add Skills Modal */}
      <AddSkillsModal
        isOpen={isSkillsModalOpen}
        onClose={() => setIsSkillsModalOpen(false)}
        onSuccess={() => {
          showToast(
            language === "bn"
              ? "নতুন দক্ষতা সফলভাবে যুক্ত হয়েছে!"
              : "Skills added successfully!"
          );
          loadProfileData();
        }}
        existingSkills={dashboardData?.skills || []}
        token={token}
      />

      {/* Logout Confirmation Dialog */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <LogOut size={26} />
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900">
                {p.logoutBtn}
              </h3>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                {p.logoutConfirm}
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="w-1/2 rounded-xl bg-slate-100 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                {c.cancel}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-1/2 rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white hover:bg-red-700 transition-colors shadow-md shadow-red-600/20 cursor-pointer"
              >
                {p.logoutBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
