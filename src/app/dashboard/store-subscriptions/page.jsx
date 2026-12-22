"use client";

import * as React from "react";
import { toast } from "sonner";
import { apiCall } from "../../../../utils/api";
import URL from "../../../../utils/url";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RefreshCw, Search, Settings2, Store } from "lucide-react";

const FEATURES = [
  { key: "manageStaff", label: "Manage Staff" },
  { key: "stockManagement", label: "Stock Management" },
  { key: "orders", label: "Orders" },
  { key: "reports", label: "Reports" },
  { key: "purchaseManagement", label: "Purchase Management" },
  { key: "batchTracking", label: "Barcode / Batch Tracking" },
  { key: "batchNumberTracking", label: "Batch Number Tracking" },
];

const formatDate = (value) => {
  if (!value) return "N/A";
  try {
    return new Date(value).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "Invalid Date";
  }
};

const daysLeft = (endDate) => {
  if (!endDate) return 0;
  return Math.max(
    0,
    Math.ceil((new Date(endDate) - new Date()) / (1000 * 60 * 60 * 24)),
  );
};

/* ------------------------------------------------------------------ */
/* One subscription's feature editor                                   */
/* ------------------------------------------------------------------ */
function FeatureEditor({ sub, label, onSaved }) {
  const [draft, setDraft] = React.useState(sub.features);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setDraft(sub.features);
  }, [sub.features]);

  const toggle = (key, value) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      // barcode ar batch number ek sathe ON thake na
      if (value && key === "batchTracking") next.batchNumberTracking = false;
      if (value && key === "batchNumberTracking") next.batchTracking = false;
      return next;
    });
  };

  const handleSave = async () => {
    const changes = {};
    FEATURES.forEach(({ key }) => {
      if (draft[key] !== sub.features[key]) changes[key] = draft[key];
    });

    if (!Object.keys(changes).length) {
      toast.info("No changes to save.");
      return;
    }

    setSaving(true);
    try {
      const response = await apiCall({
        endpoint: `${URL.adminSubscriptions}/${sub._id}/features`,
        method: "PATCH",
        body: { enabledFeatures: changes },
        token: true,
      });

      if (response?.success) {
        toast.success("Features updated successfully.");
        await onSaved();
      } else {
        toast.error(response?.message || "Failed to update features.");
      }
    } catch (err) {
      console.error("Error updating features:", err);
      toast.error("Network Error", {
        description: err.message || "Could not update features.",
      });
    } finally {
      setSaving(false);
    }
  };

  const dirty = FEATURES.some(({ key }) => draft[key] !== sub.features[key]);

  return (
    <div className="rounded-lg border p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="text-lg font-semibold">{sub.planName}</p>
          <p className="text-sm text-muted-foreground">
            ₹{sub.price} / {sub.durationDays} days · Invoices: {sub.invoiceLimit}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatDate(sub.startDate)} → {formatDate(sub.endDate)}
            {sub.status === "active" && ` · ${daysLeft(sub.endDate)} days left`}
          </p>
        </div>
        <Badge
          className={cn(
            sub.status === "active"
              ? "bg-emerald-600 hover:bg-emerald-600"
              : "bg-amber-500 hover:bg-amber-500",
          )}
        >
          {sub.status}
        </Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {FEATURES.map(({ key, label: featureLabel }) => (
          <div key={key} className="flex items-center gap-2">
            <input
              id={`${sub._id}-${key}`}
              type="checkbox"
              checked={Boolean(draft[key])}
              onChange={(e) => toggle(key, e.target.checked)}
              disabled={saving}
            />
            <Label htmlFor={`${sub._id}-${key}`}>{featureLabel}</Label>
            {draft[key] !== sub.features[key] && (
              <Badge variant="outline" className="text-[10px]">
                changed
              </Badge>
            )}
          </div>
        ))}
      </div>

      <Button onClick={handleSave} disabled={saving || !dirty} className="w-full sm:w-auto">
        {saving ? (
          <>
            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            Saving...
          </>
        ) : (
          "Save Features"
        )}
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function StoreSubscriptionsPage() {
  const [data, setData] = React.useState({
    docs: [],
    totalDocs: 0,
    page: 1,
    totalPages: 1,
  });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [selectedStoreId, setSelectedStoreId] = React.useState(null);

  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const fetchData = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (debouncedSearch) params.set("search", debouncedSearch);

      const response = await apiCall({
        endpoint: `${URL.adminStoreSubscriptions}?${params.toString()}`,
        method: "GET",
        token: true,
      });

      if (response?.success && response.data) {
        setData(response.data);
      } else {
        setError(response?.message || "Failed to fetch store subscriptions.");
      }
    } catch (err) {
      console.error("Error fetching store subscriptions:", err);
      setError("Failed to load store subscriptions. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  const selected = data.docs.find((row) => row.store._id === selectedStoreId);

  const enabledBadges = (features) =>
    FEATURES.filter(({ key }) => features?.[key]).map(({ key, label }) => (
      <Badge key={key} variant="outline" className="text-[10px]">
        {label}
      </Badge>
    ));

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden border-border/60 shadow-sm">
        <CardHeader className="border-b bg-muted/30">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-2xl">Store Plans & Features</CardTitle>
              <CardDescription>
                See each store&apos;s running and upcoming subscription, and
                enable features on them. Total stores: {data.totalDocs}
              </CardDescription>
            </div>
            <Button variant="outline" onClick={fetchData} disabled={loading}>
              <RefreshCw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 p-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by store name, contact number or email..."
              className="pl-9"
            />
          </div>

          {error ? (
            <div className="py-10 text-center text-destructive">
              {error}
              <Button onClick={fetchData} className="ml-4" variant="outline">
                Retry
              </Button>
            </div>
          ) : (
            <div className="rounded-xl border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Store</TableHead>
                    <TableHead>Current Plan</TableHead>
                    <TableHead>Enabled Features</TableHead>
                    <TableHead>Upcoming</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                        Loading...
                      </TableCell>
                    </TableRow>
                  ) : data.docs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                        No stores with a running or upcoming plan found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.docs.map((row) => (
                      <TableRow key={row.store._id}>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium">
                              {row.store.name || "Unnamed Store"}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {row.store.contactNo || "No contact"}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {row.store.type || ""}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell>
                          {row.current ? (
                            <div className="flex flex-col">
                              <span className="font-medium">{row.current.planName}</span>
                              <span className="text-xs text-muted-foreground">
                                Ends {formatDate(row.current.endDate)} ·{" "}
                                {daysLeft(row.current.endDate)} days left
                              </span>
                            </div>
                          ) : (
                            <Badge variant="secondary">No active plan</Badge>
                          )}
                        </TableCell>

                        <TableCell>
                          <div className="flex max-w-[320px] flex-wrap gap-1">
                            {row.current ? (
                              enabledBadges(row.current.features).length ? (
                                enabledBadges(row.current.features)
                              ) : (
                                <span className="text-xs text-muted-foreground">None</span>
                              )
                            ) : (
                              <span className="text-xs text-muted-foreground">-</span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          {row.upcoming.length ? (
                            <Badge className="bg-amber-500 hover:bg-amber-500">
                              {row.upcoming.length} upcoming
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">None</span>
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedStoreId(row.store._id)}
                          >
                            <Settings2 className="mr-2 h-4 w-4" />
                            Manage Features
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {data.totalPages > 1 && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= data.totalPages || loading}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(selectedStoreId)}
        onOpenChange={(open) => !open && setSelectedStoreId(null)}
      >
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-hidden p-0">
          <div className="flex max-h-[85vh] flex-col">
            <div className="border-b px-6 py-5">
              <DialogHeader className="space-y-1 text-left">
                <DialogTitle className="flex items-center gap-2">
                  <Store className="h-5 w-5 text-muted-foreground" />
                  {selected?.store?.name || "Store"}
                </DialogTitle>
                <DialogDescription>
                  Enable or disable features on this store&apos;s running and
                  upcoming subscriptions.
                </DialogDescription>
              </DialogHeader>
            </div>

            <div className="space-y-5 overflow-y-auto px-6 py-5">
              {!selected ? (
                <p className="py-10 text-center text-muted-foreground">
                  Store data not found.
                </p>
              ) : (
                <>
                  {selected.current ? (
                    <FeatureEditor
                      sub={selected.current}
                      label="Current Plan"
                      onSaved={fetchData}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">No active plan.</p>
                  )}

                  {selected.upcoming.map((sub, index) => (
                    <FeatureEditor
                      key={sub._id}
                      sub={sub}
                      label={`Upcoming Plan ${index + 1}`}
                      onSaved={fetchData}
                    />
                  ))}

                  <p className="text-xs text-muted-foreground">
                    Note: Barcode tracking and Batch number tracking cannot be
                    ON together. Turning one ON turns the other OFF.
                  </p>
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}