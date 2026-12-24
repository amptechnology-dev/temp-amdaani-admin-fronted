"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { apiCall } from "../../../../utils/api";
import URL from "../../../../utils/url";
import Cookies from "js-cookie";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";

// Custom Switch with Check/Cross icon inside the thumb
const IconSwitch = ({ checked, onCheckedChange, disabled = false }) => {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 shrink-0
        ${checked ? "bg-green-500" : "bg-gray-300"}
        ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow transform transition-transform duration-200
          ${checked ? "translate-x-5" : "translate-x-0.5"}`}
      >
        {checked ? (
          <Check className="h-3 w-3 text-green-500" strokeWidth={3} />
        ) : (
          <X className="h-3 w-3 text-gray-400" strokeWidth={3} />
        )}
      </span>
    </button>
  );
};

// Plan feature gating options
const FEATURE_OPTIONS = [
  { key: "manageStaff", label: "Manage Staff" },
  { key: "stockManagement", label: "Stock Management" },
  { key: "orders", label: "Orders" },
  { key: "reports", label: "Reports" },
  { key: "purchaseManagement", label: "Purchase Management (Vendors)" },
  { key: "batchTracking", label: "Barcode, Batch & Expiry" },
  { key: "batchNumberTracking", label: "Batch Number, Mfg & Expiry" },
];

const defaultEnabledFeatures = {
  manageStaff: false,
  stockManagement: false,
  orders: false,
  reports: false,
  purchaseManagement: false,
  batchTracking: false,
  batchNumberTracking: false,
};

// Only the features that really changed (original vs current form)

const hasBatchMode = (features) =>
  Boolean(features?.batchTracking || features?.batchNumberTracking);

// Batch or barcode ON => stock management must be ON
const withStockRule = (features) =>
  hasBatchMode(features) ? { ...features, stockManagement: true } : features;

const getChangedFeatures = (original = {}, current = {}) => {
  const changes = {};
  FEATURE_OPTIONS.forEach(({ key }) => {
    if (Boolean(original[key]) !== Boolean(current[key])) {
      changes[key] = Boolean(current[key]);
    }
  });
  return changes;
};

const AUDIO_UNIT_LABEL = {
  request: "per audio",
  second: "per second",
  minute: "per minute",
};

// "100, 200, 300" -> [100, 200, 300]
const parsePresets = (text) =>
  [
    ...new Set(
      String(text || "")
        .split(",")
        .map((x) => parseInt(x.trim()))
        .filter((n) => n > 0),
    ),
  ].sort((a, b) => a - b);

// What an amount buys at a given rate card: { audio, images }
const calcPreview = (amt, rates) => {
  const audioRate = Number(rates?.audioRate);
  const imageRate = Number(rates?.imageRate);

  const images = imageRate > 0 ? Math.floor(amt / imageRate) : 0;

  let audio = "-";
  if (audioRate > 0) {
    if (rates.audioUnit === "request") {
      audio = `${Math.floor(amt / audioRate)} audio`;
    } else {
      const perMinute =
        rates.audioUnit === "second" ? audioRate * 60 : audioRate;
      audio = `${(amt / perMinute).toFixed(1)} min audio`;
    }
  }
  return { images, audio };
};

// Returns a fresh object every time so old state is never shared
const getEmptyForm = () => ({
  name: "",
  description: "",
  price: "",
  currency: "INR",
  durationDays: 30,
  invoices: "",
  unlimitedInvoices: false,
  enabledFeatures: { ...defaultEnabledFeatures },
  features: [{ name: "", available: true, note: "" }],
  isActive: true,
  planType: "regular",
  // Regular plan: included credit + free trial
  aiCredit: "",
  aiFreeLimit: "",
  aiFreeDays: "",
  // AI plan: rate card
  audioUnit: "minute",
  audioRate: "",
  imageRate: "",
  aiPresets: "",
  aiMin: "",
  aiMax: "",
});

const Plans = () => {
  const [open, setOpen] = useState(false);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [form, setForm] = useState(getEmptyForm);
  const [applyToExisting, setApplyToExisting] = useState(false);

  const router = useRouter();

  const isAi = form.planType === "ai";

  // Access changes made while editing an existing regular plan
  const changedFeatures =
    editMode && editingPlan && form.planType === "regular"
      ? getChangedFeatures(
          { ...defaultEnabledFeatures, ...(editingPlan.enabledFeatures || {}) },
          form.enabledFeatures,
        )
      : {};
  const hasFeatureChange = Object.keys(changedFeatures).length > 0;

  // The rate card used by every wallet (the active AI Credit Plan)
  const activeAiPlan = plans.find(
    (p) => p.planType === "ai" && p.isActive !== false,
  );

  const handleUnauthorized = () => {
    Cookies.remove("token");
    toast.error("Session expired. Please log in again.");
    router.push("/login");
  };

  useEffect(() => {
    const fetchPlans = async () => {
      const res = await apiCall({ endpoint: URL.plans, method: "GET" });
      if (res.success) {
        setPlans(res.data);
      } else if (res == "Unauthorized") {
        handleUnauthorized();
      }
    };
    fetchPlans();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });
  };

  const handleFeatureChange = (index, field, value) => {
    setForm({
      ...form,
      features: form.features.map((f, i) =>
        i === index ? { ...f, [field]: value } : f,
      ),
    });
  };

  const addFeature = () => {
    setForm({
      ...form,
      features: [...form.features, { name: "", available: true, note: "" }],
    });
  };

  // Barcode and batch number can not be ON together; either one forces stock ON
  const handleAccessToggle = (key, val) => {
    const next = { ...form.enabledFeatures, [key]: val };
    if (val && key === "batchTracking") next.batchNumberTracking = false;
    if (val && key === "batchNumberTracking") next.batchTracking = false;
    setForm({ ...form, enabledFeatures: withStockRule(next) });
  };

  const handleCardClick = (plan) => {
    setEditMode(true);
    setEditingPlan(plan);
    setApplyToExisting(false);

    setForm({
      name: plan.name || "",
      description: plan.description || "",
      price: plan.price?.toString() || "",
      currency: plan.currency || "INR",
      durationDays: plan.durationDays || 30,
      invoices: plan.usageLimits?.invoices ?? "",
      unlimitedInvoices: !!plan.usageLimits?.unlimited,
      enabledFeatures: withStockRule({
        ...defaultEnabledFeatures,
        ...(plan.enabledFeatures || {}),
      }),
      features:
        plan.features?.length > 0
          ? plan.features.map((f) => ({
              name: f.name || "",
              available: f.available !== false,
              note: f.note || "",
            }))
          : [{ name: "", available: true, note: "" }],
      isActive: plan.isActive !== false,
      planType: plan.planType || "regular",
      aiCredit: plan.ai?.credit ?? "",
      aiFreeLimit: plan.ai?.freeRequestLimit ?? "",
      aiFreeDays: plan.ai?.freeDays ?? "",
      audioUnit: plan.ai?.audioUnit || "minute",
      audioRate: plan.ai?.audioRate ?? "",
      imageRate: plan.ai?.imageRate ?? "",
      aiPresets: (plan.ai?.presetAmounts || []).join(", "),
      aiMin: plan.ai?.minAmount || "",
      aiMax: plan.ai?.maxAmount || "",
    });

    setOpen(true);
  };

  const resetForm = () => {
    setForm(getEmptyForm());
    setEditMode(false);
    setEditingPlan(null);
    setApplyToExisting(false);
  };

  // Push the changed access features to running + upcoming subscriptions of this plan
  const applyFeaturesToSubscribers = async (planId, changes) => {
    try {
      const applyRes = await apiCall({
        endpoint: `${URL.adminPlans}/${planId}/apply-features`,
        method: "PATCH",
        body: { enabledFeatures: changes },
        token: true,
      });

      if (applyRes?.success) {
        const { matched = 0, updated = 0, failed = [] } = applyRes.data || {};
        toast.success(
          `Access applied to ${updated} of ${matched} subscriptions.` +
            (failed.length ? ` ${failed.length} failed.` : ""),
        );
      } else {
        toast.error(
          applyRes?.message ||
            "Plan saved, but could not update existing subscribers.",
        );
      }
    } catch (err) {
      console.error("Error applying plan features:", err);
      toast.error("Plan saved, but could not update existing subscribers.");
    }
  };

  const handleSubmit = async () => {
    if (!form.name) {
      toast.error("Please enter the plan name");
      return;
    }

    let requestBody;

    if (isAi) {
      const audioRate = Number(form.audioRate);
      const imageRate = Number(form.imageRate);
      const presets = parsePresets(form.aiPresets);
      const min = Number(form.aiMin) || 0;
      const max = Number(form.aiMax) || 0;

      if (!(audioRate > 0) || !(imageRate > 0)) {
        toast.error("Audio rate and image rate are required");
        return;
      }
      if (!presets.length && !(min > 0 && max >= min)) {
        toast.error("Add static amounts or a custom min/max");
        return;
      }
      if ((min > 0 || max > 0) && !(min > 0 && max >= min)) {
        toast.error("Custom max must be greater than or equal to custom min");
        return;
      }

      requestBody = {
        name: form.name,
        description: form.description,
        planType: "ai",
        price: 0,
        currency: form.currency,
        durationDays: 30, // not used for AI plans, kept positive for validation
        usageLimits: { invoices: 0, unlimited: false },
        enabledFeatures: { ...defaultEnabledFeatures },
        features: [],
        isActive: form.isActive,
        ai: {
          credit: 0,
          freeRequestLimit: 0,
          freeDays: 0,
          audioUnit: form.audioUnit,
          audioRate,
          imageRate,
          presetAmounts: presets,
          minAmount: min,
          maxAmount: max,
        },
      };
    } else {
      if (form.price === "") {
        toast.error("Please fill in all required fields (Name, Price)");
        return;
      }
      if (
        form.planType === "regular" &&
        !form.unlimitedInvoices &&
        form.invoices === ""
      ) {
        toast.error(
          "Please fill in Invoices/month or enable Unlimited Invoices",
        );
        return;
      }

      requestBody = {
        name: form.name,
        description: form.description,
        price: parseInt(form.price),
        currency: form.currency,
        durationDays: parseInt(form.durationDays),
        usageLimits: {
          invoices: form.unlimitedInvoices ? 0 : parseInt(form.invoices) || 0,
          unlimited: form.unlimitedInvoices,
        },
        enabledFeatures: form.enabledFeatures,
        features: form.features
          .filter((f) => f.name.trim() !== "")
          .map((f) => ({
            name: f.name,
            available: f.available,
            note: f.note,
          })),
        isActive: form.isActive,
        planType: form.planType,
        ai: {
          credit: Number(form.aiCredit) || 0,
          freeRequestLimit: parseInt(form.aiFreeLimit) || 0,
          freeDays: parseInt(form.aiFreeDays) || 0,
        },
      };
    }

    // Capture before the form is reset
    const shouldApplyToExisting =
      editMode && applyToExisting && hasFeatureChange;
    const featureChangesToApply = { ...changedFeatures };
    const planIdToApply = editingPlan?._id;

    setLoading(true);

    try {
      const endpoint = editMode
        ? `${URL.plans}/id/${editingPlan._id}`
        : URL.plans;
      const method = editMode ? "PUT" : "POST";

      const res = await apiCall({ endpoint, method, body: requestBody });

      if (res.success) {
        toast.success(
          res.message ||
            (editMode
              ? "Plan updated successfully!"
              : "Plan created successfully!"),
        );

        if (editMode) {
          setPlans(
            plans.map((plan) =>
              plan._id === editingPlan._id ? res.data : plan,
            ),
          );
        } else {
          setPlans([...plans, res.data]);
        }

        // Plan is saved. Now update the existing subscribers if asked.
        if (shouldApplyToExisting) {
          await applyFeaturesToSubscribers(
            planIdToApply,
            featureChangesToApply,
          );
        }

        resetForm();
        setOpen(false);
      } else if (res == "Unauthorized") {
        handleUnauthorized();
      } else {
        let errorMessage;
        if (res.status === 401) {
          errorMessage =
            "Unauthorized: Please check your authentication credentials";
        } else if (res.status === 403) {
          errorMessage =
            "Forbidden: You don't have permission to perform this action";
        } else {
          errorMessage =
            res.message ||
            (editMode ? "Failed to update plan" : "Failed to create plan");
        }
        toast.error(errorMessage);

        console.error("API Error:", {
          status: res.status,
          message: res.message,
          error: res.error,
          endpoint,
          method,
        });
      }
    } catch (error) {
      console.error(`Error ${editMode ? "updating" : "creating"} plan:`, error);
      toast.error(
        `An error occurred while ${editMode ? "updating" : "creating"} the plan`,
      );
    } finally {
      setLoading(false);
    }
  };

  const isFreePlan = form.price !== "" && Number(form.price) === 0;
  const presetList = parsePresets(form.aiPresets);
  const includedCredit = Number(form.aiCredit) || 0;

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6">
        <h1 className="text-2xl font-bold">Plans Master</h1>
        <Button
          onClick={() => {
            resetForm();
            setOpen(true);
          }}
        >
          + Add Plan
        </Button>
      </div>

      <ScrollArea className="h-[70vh]">
        <div className="grid gap-4 sm:grid-cols-2">
          {plans.map((plan, idx) => (
            <Card
              key={plan._id || idx}
              className="shadow-md cursor-pointer hover:shadow-lg transition-shadow"
              onClick={() => handleCardClick(plan)}
            >
              <CardHeader>
                <CardTitle className="flex justify-between items-center">
                  {plan.name}
                  <span className="text-sm text-muted-foreground font-normal">
                    Click to edit
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {plan.planType === "ai" ? (
                  <>
                    <span className="inline-block text-[11px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                      AI Credit Plan
                    </span>
                    <p className="text-sm text-muted-foreground mt-2">
                      {plan.description}
                    </p>
                    <p className="text-sm mt-2">
                      Audio: ₹{plan.ai?.audioRate}{" "}
                      {AUDIO_UNIT_LABEL[plan.ai?.audioUnit] || ""}
                    </p>
                    <p className="text-sm">
                      Image: ₹{plan.ai?.imageRate} per image
                    </p>
                    {plan.ai?.presetAmounts?.length > 0 && (
                      <p className="text-sm mt-2">
                        Packs:{" "}
                        {plan.ai.presetAmounts.map((a) => `₹${a}`).join(", ")}
                      </p>
                    )}
                    {plan.ai?.minAmount > 0 && (
                      <p className="text-sm">
                        Custom: ₹{plan.ai.minAmount} - ₹{plan.ai.maxAmount}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-lg font-semibold">
                      {plan.currency || "INR"} {plan.price} /{" "}
                      {plan.durationDays} days
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {plan.description}
                    </p>

                    {plan.planType === "topup" && (
                      <span className="inline-block mt-2 text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                        Top-up (invoices, AI credit, features)
                      </span>
                    )}

                    <p className="text-sm mt-2">
                      Invoices:{" "}
                      {plan.usageLimits?.unlimited === true
                        ? "Unlimited"
                        : `${plan.usageLimits?.invoices}/month`}
                    </p>

                    {plan.ai?.credit > 0 && (
                      <p className="text-sm">
                        Included AI Credit: ₹{plan.ai.credit}
                      </p>
                    )}
                    {plan.price === 0 && plan.ai?.freeRequestLimit > 0 && (
                      <p className="text-sm">
                        Free AI: {plan.ai.freeRequestLimit} requests /{" "}
                        {plan.ai.freeDays} days
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {FEATURE_OPTIONS.filter(
                        (opt) => plan.enabledFeatures?.[opt.key],
                      ).map((opt) => (
                        <span
                          key={opt.key}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200"
                        >
                          {opt.label}
                        </span>
                      ))}
                    </div>

                    <ul className="text-sm list-disc pl-5 mt-2">
                      {plan.features?.map((f, i) => (
                        <li
                          key={f._id || i}
                          className={f.available ? "" : "line-through"}
                        >
                          {f.name}
                          {f.note && (
                            <span className="text-muted-foreground">
                              ({f.note})
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mt-2 text-xs">
                  Status: {plan.isActive ? "Active" : "Inactive"}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </ScrollArea>

      {/* Add / Edit Plan Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg w-full max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editMode ? "Edit Plan" : "Add New Plan"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Plan Type */}
            <div className="flex flex-col md:flex-row md:items-center gap-2">
              <Label htmlFor="planType" className="md:w-40">
                Plan Type
              </Label>
              <select
                id="planType"
                name="planType"
                value={form.planType}
                onChange={handleChange}
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="regular">Regular Plan</option>
                <option value="topup">
                  Top-up (invoices, AI credit, features)
                </option>
                <option value="ai">AI Credit Plan</option>
              </select>
            </div>

            {/* Name */}
            <div className="flex flex-col md:flex-row md:items-center gap-2">
              <Label htmlFor="name" className="md:w-40">
                Name *
              </Label>
              <Input
                id="name"
                name="name"
                value={form.name}
                onChange={handleChange}
              />
            </div>

            {/* Description */}
            <div className="flex flex-col md:flex-row md:items-center gap-2">
              <Label htmlFor="description" className="md:w-40">
                Description
              </Label>
              <Input
                id="description"
                name="description"
                value={form.description}
                onChange={handleChange}
              />
            </div>

            {/* ============ AI CREDIT PLAN ============ */}
            {isAi && (
              <div className="border-t pt-4 space-y-3">
                <Label className="block">Charge per use (₹)</Label>
                <p className="text-xs text-muted-foreground">
                  This rate card is used for every store's AI wallet, including
                  credit that comes with regular plans. Keep only one AI Credit
                  Plan active.
                </p>

                <div className="flex flex-col md:flex-row md:items-center gap-2">
                  <Label htmlFor="audioUnit" className="md:w-40">
                    Audio billed
                  </Label>
                  <select
                    id="audioUnit"
                    name="audioUnit"
                    value={form.audioUnit}
                    onChange={handleChange}
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="request">Per audio (fixed)</option>
                    <option value="second">Per second</option>
                    <option value="minute">Per minute</option>
                  </select>
                </div>

                <div className="flex flex-col md:flex-row md:items-center gap-2">
                  <Label htmlFor="audioRate" className="md:w-40">
                    Audio rate (₹) *
                  </Label>
                  <Input
                    id="audioRate"
                    type="number"
                    min="0"
                    step="0.01"
                    name="audioRate"
                    value={form.audioRate}
                    onChange={handleChange}
                    placeholder="0.78"
                  />
                </div>

                <div className="flex flex-col md:flex-row md:items-center gap-2">
                  <Label htmlFor="imageRate" className="md:w-40">
                    Image rate (₹) *
                  </Label>
                  <Input
                    id="imageRate"
                    type="number"
                    min="0"
                    step="0.01"
                    name="imageRate"
                    value={form.imageRate}
                    onChange={handleChange}
                    placeholder="0.96"
                  />
                </div>

                <div className="border-t pt-4 space-y-3">
                  <Label className="block">
                    Amount options shown to the user
                  </Label>

                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <Label htmlFor="aiPresets" className="md:w-40">
                      Static amounts
                    </Label>
                    <Input
                      id="aiPresets"
                      name="aiPresets"
                      value={form.aiPresets}
                      onChange={handleChange}
                      placeholder="100, 200, 300, 500"
                    />
                  </div>

                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <Label htmlFor="aiMin" className="md:w-40">
                      Custom Min (₹)
                    </Label>
                    <Input
                      id="aiMin"
                      type="number"
                      min="0"
                      name="aiMin"
                      value={form.aiMin}
                      onChange={handleChange}
                      placeholder="50"
                    />
                  </div>

                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <Label htmlFor="aiMax" className="md:w-40">
                      Custom Max (₹)
                    </Label>
                    <Input
                      id="aiMax"
                      type="number"
                      min="0"
                      name="aiMax"
                      value={form.aiMax}
                      onChange={handleChange}
                      placeholder="5000"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Leave Custom Min/Max empty to allow only the static amounts.
                    The full amount goes to the wallet; GST is charged on top.
                  </p>
                </div>

                {presetList.length > 0 &&
                  Number(form.audioRate) > 0 &&
                  Number(form.imageRate) > 0 && (
                    <div className="bg-gray-50 rounded-md p-3 space-y-1">
                      <p className="text-xs font-medium">
                        What the user gets (audio and images use the same
                        wallet)
                      </p>
                      {presetList.map((amt) => {
                        const p = calcPreview(amt, form);
                        return (
                          <p
                            key={amt}
                            className="text-xs text-muted-foreground"
                          >
                            ₹{amt} → {p.audio} or {p.images} images
                          </p>
                        );
                      })}
                    </div>
                  )}
              </div>
            )}

            {/* ============ REGULAR / TOP-UP ============ */}
            {!isAi && (
              <>
                <div className="flex flex-col md:flex-row md:items-center gap-2">
                  <Label htmlFor="price" className="md:w-40">
                    Price *
                  </Label>
                  <Input
                    id="price"
                    type="number"
                    name="price"
                    value={form.price}
                    onChange={handleChange}
                  />
                </div>

                <div className="flex flex-col md:flex-row md:items-center gap-2">
                  <Label htmlFor="currency" className="md:w-40">
                    Currency
                  </Label>
                  <Input
                    id="currency"
                    name="currency"
                    value={form.currency}
                    onChange={handleChange}
                  />
                </div>

                <div className="flex flex-col md:flex-row md:items-center gap-2">
                  <Label htmlFor="durationDays" className="md:w-40">
                    Duration (days)
                  </Label>
                  <Input
                    id="durationDays"
                    type="number"
                    name="durationDays"
                    value={form.durationDays}
                    onChange={handleChange}
                  />
                </div>

                {/* Invoices Section */}
                <div className="border-t pt-4 space-y-3">
                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <Label htmlFor="invoices" className="md:w-40">
                      Invoices/month {form.planType === "regular" && "*"}
                    </Label>
                    <Input
                      id="invoices"
                      type="number"
                      name="invoices"
                      value={form.invoices}
                      onChange={handleChange}
                      disabled={form.unlimitedInvoices}
                      placeholder="Enter number"
                    />
                  </div>

                  <div className="flex items-center justify-between bg-gray-50 p-3 rounded-md">
                    <Label
                      htmlFor="unlimitedInvoices"
                      className="cursor-pointer"
                    >
                      Unlimited Invoices
                    </Label>
                    <IconSwitch
                      checked={form.unlimitedInvoices}
                      onCheckedChange={(val) =>
                        setForm({
                          ...form,
                          unlimitedInvoices: val,
                          invoices: val ? "0" : "",
                        })
                      }
                    />
                  </div>
                </div>

                {/* AI credit that comes with this plan */}
                <div className="border-t pt-4 space-y-3">
                  <Label className="block">AI Voice / Image</Label>

                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <Label htmlFor="aiCredit" className="md:w-40">
                      Included AI Credit (₹)
                    </Label>
                    <Input
                      id="aiCredit"
                      type="number"
                      min="0"
                      name="aiCredit"
                      value={form.aiCredit}
                      onChange={handleChange}
                      placeholder="0"
                    />
                  </div>

                  {includedCredit > 0 &&
                    (activeAiPlan ? (
                      <div className="bg-gray-50 rounded-md p-3 space-y-1">
                        <p className="text-xs font-medium">
                          Added to the wallet when this plan is bought. At the
                          current AI rates (₹{activeAiPlan.ai?.audioRate}{" "}
                          {AUDIO_UNIT_LABEL[activeAiPlan.ai?.audioUnit] || ""},
                          ₹{activeAiPlan.ai?.imageRate} per image):
                        </p>
                        <p className="text-xs text-muted-foreground">
                          ₹{includedCredit} →{" "}
                          {calcPreview(includedCredit, activeAiPlan.ai).audio}{" "}
                          or{" "}
                          {calcPreview(includedCredit, activeAiPlan.ai).images}{" "}
                          images
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-red-600">
                        No active AI Credit Plan found. Create one first,
                        otherwise this credit cannot be used (the rates come
                        from the AI Credit Plan).
                      </p>
                    ))}

                  {includedCredit === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Leave 0 if this plan should not include any AI credit.
                      Users can still buy AI credit separately.
                    </p>
                  )}

                  {isFreePlan && (
                    <>
                      <div className="flex flex-col md:flex-row md:items-center gap-2">
                        <Label htmlFor="aiFreeLimit" className="md:w-40">
                          Free AI requests
                        </Label>
                        <Input
                          id="aiFreeLimit"
                          type="number"
                          min="0"
                          name="aiFreeLimit"
                          value={form.aiFreeLimit}
                          onChange={handleChange}
                          placeholder="20"
                        />
                      </div>
                      <div className="flex flex-col md:flex-row md:items-center gap-2">
                        <Label htmlFor="aiFreeDays" className="md:w-40">
                          Free AI days
                        </Label>
                        <Input
                          id="aiFreeDays"
                          type="number"
                          min="0"
                          name="aiFreeDays"
                          value={form.aiFreeDays}
                          onChange={handleChange}
                          placeholder="7"
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Each audio or image counts as 1 free request. Fill in
                        both fields; set 0 to turn off free AI.
                      </p>
                    </>
                  )}
                </div>

                {/* Plan Access (feature gating) */}
                <div className="border-t pt-4">
                  <Label className="mb-3 block">Plan Access</Label>
                  <p className="text-xs text-muted-foreground mb-3">
                    Keep everything off for the free plan. It can only create
                    invoices.
                  </p>
                  <div className="space-y-2">
                    {FEATURE_OPTIONS.map((opt) => (
                      <div
                        key={opt.key}
                        className="flex items-center justify-between bg-gray-50 p-3 rounded-md"
                      >
                        <span className="text-sm">{opt.label}</span>
                        <IconSwitch
                          checked={!!form.enabledFeatures[opt.key]}
                          disabled={
                            opt.key === "stockManagement" &&
                            hasBatchMode(form.enabledFeatures)
                          }
                          onCheckedChange={(val) =>
                            handleAccessToggle(opt.key, val)
                          }
                        />
                      </div>
                    ))}
                  </div>

                  {/* Apply to existing subscribers */}
                  {hasFeatureChange && (
                    <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4">
                      <div className="flex items-start gap-3">
                        <input
                          id="applyToExisting"
                          type="checkbox"
                          className="mt-1 h-4 w-4"
                          checked={applyToExisting}
                          onChange={(e) => setApplyToExisting(e.target.checked)}
                        />
                        <div className="space-y-1">
                          <Label
                            htmlFor="applyToExisting"
                            className="cursor-pointer font-medium"
                          >
                            Apply these access changes to existing subscribers
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Stores that are using this plan right now (running
                            and upcoming) will also get these changes. If you do
                            not tick this, only new subscriptions get them.
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Changed:{" "}
                            {Object.entries(changedFeatures)
                              .map(([key, value]) => {
                                const label =
                                  FEATURE_OPTIONS.find((o) => o.key === key)
                                    ?.label || key;
                                return `${label} → ${value ? "ON" : "OFF"}`;
                              })
                              .join(", ")}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Features Section */}
                <div className="border-t pt-4">
                  <Label className="mb-3 block">Features</Label>
                  <div className="space-y-2">
                    {form.features.map((f, index) => (
                      <div
                        key={index}
                        className="flex flex-col gap-2 p-3 border rounded-md bg-gray-50"
                      >
                        <div className="flex flex-col md:flex-row gap-2">
                          <Input
                            placeholder="Feature name"
                            value={f.name}
                            onChange={(e) =>
                              handleFeatureChange(index, "name", e.target.value)
                            }
                            className="flex-1"
                          />
                          <Input
                            placeholder="Note (optional)"
                            value={f.note}
                            onChange={(e) =>
                              handleFeatureChange(index, "note", e.target.value)
                            }
                            className="flex-1"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs">Available</span>
                          <IconSwitch
                            checked={f.available}
                            onCheckedChange={(val) =>
                              handleFeatureChange(index, "available", val)
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={addFeature}
                  >
                    + Add Feature
                  </Button>
                </div>
              </>
            )}

            {/* Active Toggle */}
            <div className="border-t pt-4 flex items-center justify-between">
              <Label htmlFor="isActive" className="cursor-pointer">
                Active
              </Label>
              <IconSwitch
                checked={form.isActive}
                onCheckedChange={(val) => setForm({ ...form, isActive: val })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                resetForm();
                setOpen(false);
              }}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={loading}>
              {loading
                ? editMode
                  ? "Updating..."
                  : "Creating..."
                : editMode
                  ? "Update Plan"
                  : "Save Plan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Plans;
