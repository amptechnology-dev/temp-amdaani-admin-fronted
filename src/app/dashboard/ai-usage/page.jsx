"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { apiCall } from "../../../../utils/api";
import URL from "../../../../utils/url";
import Cookies from "js-cookie";
import { useRouter } from "next/navigation";

const money = (n, d = 2) => `₹${Number(n || 0).toFixed(d)}`;
const num = (n) => Number(n || 0).toLocaleString("en-IN");
const dateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

const ProfitText = ({ value, digits = 2 }) => (
  <span className={value >= 0 ? "text-green-600" : "text-red-600"}>
    {money(value, digits)}
  </span>
);

const emptySummary = {
  stores: 0,
  voiceCount: 0,
  imageCount: 0,
  freeCount: 0,
  audioSeconds: 0,
  inputTokens: 0,
  outputTokens: 0,
  charged: 0,
  cost: 0,
  profit: 0,
};

const AiUsage = () => {
  const router = useRouter();

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(emptySummary);
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Store details dialog
  const [detailStore, setDetailStore] = useState(null);
  const [detailRows, setDetailRows] = useState([]);
  const [detailPage, setDetailPage] = useState(1);
  const [detailPages, setDetailPages] = useState(1);
  const [detailLoading, setDetailLoading] = useState(false);

  const handleUnauthorized = () => {
    Cookies.remove("token");
    toast.error("Session expired. Please log in again.");
    router.push("/login");
  };

  const dateParams = (params) => {
    if (startDate && endDate) {
      params.set("startDate", startDate);
      params.set("endDate", endDate);
    }
  };

  const fetchReport = async (pageNo = 1) => {
    if ((startDate && !endDate) || (!startDate && endDate)) {
      toast.error("Please select both From and To dates");
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(pageNo), limit: "20" });
      dateParams(params);
      if (search.trim()) params.set("search", search.trim());

      const res = await apiCall({
        endpoint: `${URL.aiUsage}?${params.toString()}`,
        method: "GET",
      });

      if (res.success) {
        setSummary(res.data.summary || emptySummary);
        setRows(res.data.docs || []);
        setPage(res.data.page || 1);
        setTotalPages(res.data.totalPages || 1);
      } else if (res == "Unauthorized") {
        handleUnauthorized();
      } else {
        toast.error(res.message || "Failed to load AI usage");
      }
    } catch (error) {
      console.error("AI usage error:", error);
      toast.error("Failed to load AI usage");
    } finally {
      setLoading(false);
    }
  };

  const fetchDetails = async (store, pageNo = 1) => {
    setDetailLoading(true);
    try {
      const params = new URLSearchParams({ page: String(pageNo), limit: "20" });
      dateParams(params);

      const res = await apiCall({
        endpoint: `${URL.aiUsage}/${store.storeId}?${params.toString()}`,
        method: "GET",
      });

      if (res.success) {
        setDetailRows(res.data.rows || []);
        setDetailPage(res.data.page || 1);
        setDetailPages(res.data.totalPages || 1);
      } else if (res == "Unauthorized") {
        handleUnauthorized();
      } else {
        toast.error(res.message || "Failed to load details");
      }
    } catch (error) {
      console.error("AI usage details error:", error);
      toast.error("Failed to load details");
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    fetchReport(1);
  }, []);

  const openDetails = (store) => {
    setDetailStore(store);
    setDetailRows([]);
    fetchDetails(store, 1);
  };

  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setSearch("");
    setTimeout(() => fetchReport(1), 0);
  };

  const totalTokens = summary.inputTokens + summary.outputTokens;

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">AI Usage</h1>
        <p className="text-sm text-muted-foreground">
          Charged = what the user paid from the wallet. Actual cost = what
          Google billed us, calculated from the real token usage.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="from">From</Label>
          <Input
            id="from"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="to">To</Label>
          <Input
            id="to"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
        <div className="space-y-1 md:w-64">
          <Label htmlFor="search">Store</Label>
          <Input
            id="search"
            placeholder="Search store name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchReport(1)}
          />
        </div>
        <Button onClick={() => fetchReport(1)} disabled={loading}>
          {loading ? "Loading..." : "Apply"}
        </Button>
        <Button variant="outline" onClick={clearFilters} disabled={loading}>
          Clear
        </Button>
      </div>

      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Charged to users</p>
            <p className="text-2xl font-bold">{money(summary.charged)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Actual AI cost</p>
            <p className="text-2xl font-bold">{money(summary.cost, 4)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Profit / Loss</p>
            <p className="text-2xl font-bold">
              <ProfitText value={summary.profit} />
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Requests</p>
            <p className="text-2xl font-bold">
              {num(summary.voiceCount + summary.imageCount)}
            </p>
            <p className="text-xs text-muted-foreground">
              {num(summary.voiceCount)} voice · {num(summary.imageCount)} image
              · {num(summary.freeCount)} free
            </p>
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-muted-foreground">
        Tokens: {num(totalTokens)} total ({num(summary.inputTokens)} input +{" "}
        {num(summary.outputTokens)} output) · Audio:{" "}
        {(summary.audioSeconds / 60).toFixed(1)} min · {num(summary.stores)}{" "}
        stores
      </p>

      {/* Store table */}
      <div className="border rounded-md overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="p-3">Store</th>
              <th className="p-3">Voice</th>
              <th className="p-3">Image</th>
              <th className="p-3">Tokens (in / out)</th>
              <th className="p-3">Charged</th>
              <th className="p-3">Actual cost</th>
              <th className="p-3">Profit</th>
              <th className="p-3">Balance</th>
              <th className="p-3">Last used</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-muted-foreground">
                  {loading ? "Loading..." : "No AI usage found"}
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr
                key={r.storeId}
                className="border-t cursor-pointer hover:bg-gray-50"
                onClick={() => openDetails(r)}
              >
                <td className="p-3">
                  <p className="font-medium">{r.storeName}</p>
                  <p className="text-xs text-muted-foreground">{r.contactNo}</p>
                </td>
                <td className="p-3">
                  {num(r.voiceCount)}
                  <p className="text-xs text-muted-foreground">
                    {(r.audioSeconds / 60).toFixed(1)} min
                  </p>
                </td>
                <td className="p-3">{num(r.imageCount)}</td>
                <td className="p-3">
                  {num(r.inputTokens)} / {num(r.outputTokens)}
                </td>
                <td className="p-3">{money(r.charged)}</td>
                <td className="p-3">{money(r.cost, 4)}</td>
                <td className="p-3">
                  <ProfitText value={r.profit} />
                </td>
                <td className="p-3">{money(r.balance)}</td>
                <td className="p-3">{dateTime(r.lastUsedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1 || loading}
          onClick={() => fetchReport(page - 1)}
        >
          Previous
        </Button>
        <span className="text-sm">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages || loading}
          onClick={() => fetchReport(page + 1)}
        >
          Next
        </Button>
      </div>

      {/* Store details */}
      <Dialog
        open={!!detailStore}
        onOpenChange={(o) => {
          if (!o) setDetailStore(null);
        }}
      >
        <DialogContent className="max-w-4xl w-full max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detailStore?.storeName} · AI requests</DialogTitle>
          </DialogHeader>

          <div className="border rounded-md overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left">
                <tr>
                  <th className="p-2">Date</th>
                  <th className="p-2">Type</th>
                  <th className="p-2">User</th>
                  <th className="p-2">Audio</th>
                  <th className="p-2">Tokens (in / out)</th>
                  <th className="p-2">Charged</th>
                  <th className="p-2">Actual cost</th>
                  <th className="p-2">Profit</th>
                </tr>
              </thead>
              <tbody>
                {detailRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="p-6 text-center text-muted-foreground"
                    >
                      {detailLoading ? "Loading..." : "No requests found"}
                    </td>
                  </tr>
                )}
                {detailRows.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2 whitespace-nowrap">{dateTime(r.date)}</td>
                    <td className="p-2">
                      <span className="capitalize">{r.feature}</span>
                      {r.source === "free" && (
                        <span className="ml-1 text-[11px] px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          free
                        </span>
                      )}
                      <p className="text-xs text-muted-foreground">{r.model}</p>
                    </td>
                    <td className="p-2">{r.userName}</td>
                    <td className="p-2">
                      {r.feature === "voice" ? `${r.seconds}s` : "-"}
                    </td>
                    <td className="p-2">
                      {num(r.inputTokens)} / {num(r.outputTokens)}
                    </td>
                    <td className="p-2">{money(r.charged)}</td>
                    <td className="p-2">{money(r.cost, 4)}</td>
                    <td className="p-2">
                      <ProfitText value={r.profit} digits={4} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              disabled={detailPage <= 1 || detailLoading}
              onClick={() => fetchDetails(detailStore, detailPage - 1)}
            >
              Previous
            </Button>
            <span className="text-sm">
              Page {detailPage} of {detailPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={detailPage >= detailPages || detailLoading}
              onClick={() => fetchDetails(detailStore, detailPage + 1)}
            >
              Next
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AiUsage;