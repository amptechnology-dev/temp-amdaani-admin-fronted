"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { format } from "date-fns";
import {
  Calendar as CalendarIcon,
  PlusCircle,
  RefreshCw,
  LayoutGrid,
  Table as TableIcon,
  Pencil,
  ImageOff,
  X,
  Play
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiCall } from "../../../../utils/api";
import URL from "../../../../utils/url";
import { toast } from "sonner";

const MAX_IMAGE_MB = 5;
const MAX_VIDEO_MB = 50;

const POSITIONS = [
  { value: "dashboard", label: "Dashboard" },
  { value: "invoice_header", label: "Invoice Header" },
  { value: "invoice_footer", label: "Invoice Footer" },
];

const EMPTY_FORM = {
  title: "",
  redirectUrl: "",
  position: "dashboard",
  startDate: undefined,
  endDate: undefined,
  isActive: true,
  image: null, // File (new) or string (saved URL)
  video: null,
  removeImage: false,
  removeVideo: false,
};

const formatLocalDate = (date) => (date ? format(date, "yyyy-MM-dd") : "");

const formatDate = (value) => (value ? format(new Date(value), "PPP") : "Not set");

// `URL` is shadowed by the API url import, so use window.URL here
const usePreview = (file) => {
  const [preview, setPreview] = React.useState("");

  React.useEffect(() => {
    if (!file || typeof file === "string") {
      setPreview(file || "");
      return;
    }
    const objectUrl = window.URL.createObjectURL(file);
    setPreview(objectUrl);
    return () => window.URL.revokeObjectURL(objectUrl);
  }, [file]);

  return preview;
};

const MediaField = ({ type, file, onSelect, onRemove }) => {
  const preview = usePreview(file);
  const inputRef = React.useRef(null);
  const isImage = type === "image";
  const maxMb = isImage ? MAX_IMAGE_MB : MAX_VIDEO_MB;

  const handleChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > maxMb * 1024 * 1024) {
      toast.error(`${isImage ? "Image" : "Video"} must be ${maxMb}MB or smaller.`);
      e.target.value = "";
      return;
    }
    onSelect(selected);
  };

  const handleRemove = () => {
    if (inputRef.current) inputRef.current.value = "";
    onRemove();
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={type}>
        {isImage ? "Image" : "Video"} (max {maxMb}MB)
      </Label>
      <Input
        ref={inputRef}
        id={type}
        type="file"
        accept={isImage ? "image/jpeg,image/png" : "video/mp4,video/webm"}
        onChange={handleChange}
      />
      {preview && (
        <div className="relative">
          {isImage ? (
            <img src={preview} alt="Ad preview" className="w-full h-40 object-cover rounded-md border" />
          ) : (
            <video src={preview} controls className="w-full h-40 rounded-md border bg-black" />
          )}
          <Button
            type="button"
            size="icon"
            variant="destructive"
            className="absolute top-2 right-2 h-7 w-7"
            onClick={handleRemove}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
};

const DateField = ({ label, value, onChange, disabled }) => (
  <div className="space-y-2">
    <Label>{label}</Label>
    <div className="flex gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className={cn(
              "flex-1 justify-start text-left font-normal",
              !value && "text-muted-foreground"
            )}
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {value ? format(value, "PPP") : "Pick a date"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={value}
            onSelect={onChange}
            disabled={disabled}
            initialFocus
          />
        </PopoverContent>
      </Popover>
      {value && (
        <Button type="button" variant="ghost" size="icon" onClick={() => onChange(undefined)}>
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  </div>
);

const formatDuration = (seconds) => {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

const AdThumbnail = ({ ad, className }) => {
  const videoRef = React.useRef(null);
  const [duration, setDuration] = React.useState(0);
  const [hovering, setHovering] = React.useState(false);
  const [playerOpen, setPlayerOpen] = React.useState(false);

  if (!ad.videoUrl) {
    return ad.imageUrl ? (
      <img src={ad.imageUrl} alt={ad.title || "Ad"} className={cn("object-cover", className)} />
    ) : (
      <div className={cn("flex items-center justify-center bg-gray-100 text-gray-400", className)}>
        <ImageOff className="h-5 w-5" />
      </div>
    );
  }

  const startPreview = () => {
    setHovering(true);
    videoRef.current?.play().catch(() => {});
  };

  const stopPreview = () => {
    setHovering(false);
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 1;
  };

  return (
    // stops clicks here (including the player dialog) from opening the edit form
    <div onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label="Play video"
        onClick={() => {
          stopPreview();
          setPlayerOpen(true);
        }}
        onMouseEnter={startPreview}
        onMouseLeave={stopPreview}
        className={cn("relative block overflow-hidden bg-black", className)}
      >
        <video
          ref={videoRef}
          src={`${ad.videoUrl}#t=1`}
          muted
          loop
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          className="h-full w-full object-cover"
        />

        {/* custom image works as the thumbnail until hover */}
        {ad.imageUrl && !hovering && (
          <img src={ad.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}

        <span className="absolute inset-0 flex items-center justify-center bg-black/10">
          <span className="rounded-full bg-black/70 p-1.5 sm:p-2">
            <Play className="h-4 w-4 fill-white text-white" />
          </span>
        </span>

        {duration > 0 && className?.includes("aspect-video") && (
          <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
            {formatDuration(duration)}
          </span>
        )}
      </button>

      <Dialog open={playerOpen} onOpenChange={setPlayerOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{ad.title || "Untitled"}</DialogTitle>
            <DialogDescription>Video preview</DialogDescription>
          </DialogHeader>
          <video
            src={ad.videoUrl}
            controls
            autoPlay
            playsInline
            className="aspect-video w-full rounded-md bg-black"
          />
        </DialogContent>
      </Dialog>
    </div>
  );
};

const StatusBadge = ({ active }) => (
  <span
    className={cn(
      "px-2 py-1 rounded-full text-xs font-medium",
      active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
    )}
  >
    {active ? "Active" : "Inactive"}
  </span>
);

const Ads = () => {
  const [ads, setAds] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [viewMode, setViewMode] = React.useState("grid");
  const [submitting, setSubmitting] = React.useState(false);
  const [selectedAdId, setSelectedAdId] = React.useState(null);
  const [form, setForm] = React.useState(EMPTY_FORM);

  const editMode = Boolean(selectedAdId);

  const updateForm = (changes) => setForm((prev) => ({ ...prev, ...changes }));

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setSelectedAdId(null);
  };

  const fetchAds = async () => {
    setLoading(true);
    try {
      const response = await apiCall({ endpoint: URL.ads, method: "GET", token: true });

      if (response?.success && Array.isArray(response.data)) {
        setAds(response.data);
      } else {
        setAds([]);
        toast.error(response?.message || "Failed to fetch ads.");
      }
    } catch (error) {
      setAds([]);
      toast.error("Network Error", { description: error.message || "Could not fetch ads." });
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchAds();
  }, []);

  const handleCreateClick = () => {
    resetForm();
    setOpen(true);
  };

  const handleEditClick = async (id) => {
    try {
      const response = await apiCall({
        endpoint: `${URL.ads}/id/${id}`,
        method: "GET",
        token: true,
      });

      if (!response?.success) {
        toast.error(response?.message || "Failed to load ad details.");
        return;
      }

      const ad = response.data;
      setSelectedAdId(ad._id);
      setForm({
        ...EMPTY_FORM,
        title: ad.title || "",
        redirectUrl: ad.redirectUrl || "",
        position: ad.position || "dashboard",
        startDate: ad.startDate ? new Date(ad.startDate) : undefined,
        endDate: ad.endDate ? new Date(ad.endDate) : undefined,
        isActive: ad.isActive,
        image: ad.imageUrl || null,
        video: ad.videoUrl || null,
      });
      setOpen(true);
    } catch (error) {
      toast.error("Network Error", { description: error.message });
    }
  };

  const handleSubmit = async () => {
    const { title, redirectUrl, position, startDate, endDate, isActive } = form;

    if (startDate && endDate && endDate <= startDate) {
      toast.error("End date must be after start date.");
      return;
    }

    const formData = new FormData();
    formData.append("title", title.trim());
    formData.append("redirectUrl", redirectUrl.trim());
    formData.append("position", position);
    formData.append("startDate", formatLocalDate(startDate));
    formData.append("endDate", formatLocalDate(endDate));

    if (form.image instanceof File) formData.append("image", form.image);
    if (form.video instanceof File) formData.append("video", form.video);

    if (editMode) {
      formData.append("isActive", isActive);
      if (form.removeImage) formData.append("removeImage", true);
      if (form.removeVideo) formData.append("removeVideo", true);
    }

    setSubmitting(true);
    try {
      const response = await apiCall({
        endpoint: editMode ? `${URL.ads}/id/${selectedAdId}` : URL.ads,
        method: editMode ? "PUT" : "POST",
        body: formData,
        token: true,
      });

      if (!response?.success) {
        toast.error(response?.message || "Failed to save ad.");
        return;
      }

      toast.success(editMode ? "Ad updated successfully!" : "Ad created successfully!");
      setOpen(false);
      resetForm();
      await fetchAds();
    } catch (error) {
      toast.error("Network Error", { description: error.message });
    } finally {
      setSubmitting(false);
    }
  };

  const renderFormDialog = () => (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editMode ? "Edit Ad" : "Create New Ad"}</DialogTitle>
          <DialogDescription>All fields are optional.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Ad Title</Label>
            <Input
              id="title"
              value={form.title}
              onChange={(e) => updateForm({ title: e.target.value })}
              placeholder="Enter ad title"
            />
          </div>

          <MediaField
            type="image"
            file={form.image}
            onSelect={(file) => updateForm({ image: file, removeImage: false })}
            onRemove={() => updateForm({ image: null, removeImage: true })}
          />

          <MediaField
            type="video"
            file={form.video}
            onSelect={(file) => updateForm({ video: file, removeVideo: false })}
            onRemove={() => updateForm({ video: null, removeVideo: true })}
          />

          <div className="space-y-2">
            <Label htmlFor="url">Redirect URL</Label>
            <Input
              id="url"
              type="url"
              placeholder="https://example.com"
              value={form.redirectUrl}
              onChange={(e) => updateForm({ redirectUrl: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="position">Position</Label>
            <select
              id="position"
              value={form.position}
              onChange={(e) => updateForm({ position: e.target.value })}
              className="flex h-10 w-full rounded-md border px-3 py-2 text-sm"
            >
              {POSITIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <DateField
            label="Start Date"
            value={form.startDate}
            onChange={(startDate) => updateForm({ startDate })}
            disabled={{ before: new Date() }}
          />

          <DateField
            label="End Date"
            value={form.endDate}
            onChange={(endDate) => updateForm({ endDate })}
          />

          {editMode && (
            <div className="flex items-center gap-2">
              <input
                id="active"
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => updateForm({ isActive: e.target.checked })}
              />
              <Label htmlFor="active">Active</Label>
            </div>
          )}

          <Button className="w-full" onClick={handleSubmit} disabled={submitting}>
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                {editMode ? "Updating..." : "Creating..."}
              </>
            ) : editMode ? (
              "Update Ad"
            ) : (
              "Save Ad"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  const emptyMessage = loading ? "Loading ads..." : ads.length === 0 ? "No ads found" : "";

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Ads Master</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setViewMode("grid")}
            className={cn(viewMode === "grid" && "bg-gray-200")}
          >
            <LayoutGrid className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setViewMode("table")}
            className={cn(viewMode === "table" && "bg-gray-200")}
          >
            <TableIcon className="w-4 h-4" />
          </Button>
          <Button variant="outline" onClick={fetchAds} disabled={loading}>
            <RefreshCw className={cn("w-4 h-4 mr-2", loading && "animate-spin")} />
            Refresh
          </Button>
          <Button onClick={handleCreateClick}>
            <PlusCircle className="w-4 h-4 mr-2" />
            Create Ad
          </Button>
        </div>
      </div>

      {viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {emptyMessage ? (
            <div className="col-span-full text-center py-8 text-muted-foreground">{emptyMessage}</div>
          ) : (
            ads.map((ad) => (
              <div
                key={ad._id}
                onClick={() => handleEditClick(ad._id)}
                className="border rounded-lg overflow-hidden shadow-sm cursor-pointer hover:shadow-md transition"
              >
                <AdThumbnail ad={ad} className="aspect-video w-full" />
                <div className="p-4 space-y-2">
                  <h3 className="font-medium">{ad.title || "Untitled"}</h3>
                  <p className="text-xs text-gray-500">
                    {formatDate(ad.startDate)} → {formatDate(ad.endDate)}
                  </p>
                  <StatusBadge active={ad.isActive} />
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Media</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Redirect URL</TableHead>
                <TableHead>Position</TableHead>
                <TableHead>Start Date</TableHead>
                <TableHead>End Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Edit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {emptyMessage ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    {emptyMessage}
                  </TableCell>
                </TableRow>
              ) : (
                ads.map((ad) => (
                  <TableRow key={ad._id}>
                    <TableCell>
                      <AdThumbnail ad={ad} className="h-12 w-20 rounded" />
                    </TableCell>
                    <TableCell>{ad.title || "Untitled"}</TableCell>
                    <TableCell>{ad.redirectUrl || "Not set"}</TableCell>
                    <TableCell>{ad.position}</TableCell>
                    <TableCell>{formatDate(ad.startDate)}</TableCell>
                    <TableCell>{formatDate(ad.endDate)}</TableCell>
                    <TableCell>
                      <StatusBadge active={ad.isActive} />
                    </TableCell>
                    <TableCell>
                      <Button size="icon" variant="ghost" onClick={() => handleEditClick(ad._id)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {renderFormDialog()}
    </div>
  );
};

export default Ads;