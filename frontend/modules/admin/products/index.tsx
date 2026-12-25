"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  flexRender, getCoreRowModel, useReactTable,
  type ColumnDef, type RowSelectionState, type VisibilityState,
} from "@tanstack/react-table";
import { ArchiveIcon, ArrowDownUpIcon, ArrowUpRightIcon, CheckIcon, Columns3Icon, EllipsisIcon, EyeIcon, PackageIcon, PlusIcon, RotateCcwIcon, SearchIcon } from "lucide-react";
import { toast } from "sonner";
import { motion, useReducedMotion } from "motion/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  buildAdminProductListUrl, parseAdminProductListResponse, submitProductStatusAction,
  type AdminProductListItem, type AdminProductListResponse, type AdminProductSortField,
  type AdminProductSortOrder, type AdminProductStatusFilter,
} from "@/lib/admin-product-listing.mts";
import { formatUsd } from "@/lib/currency.mts";
import { ProductImage } from "./components/product-image";

const statuses = ["ALL", "ACTIVE", "DRAFT", "ARCHIVED"] as const;
const sortFields = ["createdAt", "updatedAt", "name", "price"] as const;
const optionalColumns = ["category", "collections", "stock", "updated"] as const;
type BulkAction = "ACTIVE" | "DRAFT" | "archive" | "restore" | "delete";
const label = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();
const date = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
};
const editUrl = (id: string) => `/admin/products/editor?productId=${encodeURIComponent(id)}`;

export default function AdminProductsPage() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const pathname = usePathname();
  const params = useSearchParams();
  const search = params.get("search") ?? "";
  const status = statuses.find((item) => item === params.get("status")) ?? "ALL";
  const sortBy = sortFields.find((item) => item === params.get("sortBy")) ?? "updatedAt";
  const sortOrder: AdminProductSortOrder = params.get("sortOrder") === "asc" ? "asc" : "desc";
  const attention = params.get("attention") === "images" ? "images" : params.get("attention") === "stock" ? "stock" : undefined;
  const page = Math.max(1, Math.min(100000, Math.floor(Number(params.get("page")) || 1)));
  const hidden = (params.get("hidden") ?? "").split(",");
  const requestUrl = buildAdminProductListUrl({ page, limit: 20, search, status, sortBy, sortOrder, attention });
  const [settled, setSettled] = useState<{ key: string; data: AdminProductListResponse | null; error?: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [quickView, setQuickView] = useState<AdminProductListItem | null>(null);
  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = `${requestUrl}::${revision}`;
  const data = settled?.key === key ? settled.data : null;
  const error = settled?.key === key ? settled.error : undefined;
  const loading = settled?.key !== key;

  function updateUrl(changes: Record<string, string | null>, resetPage = true) {
    const next = new URLSearchParams(params.toString());
    if (resetPage) next.delete("page");
    for (const [name, value] of Object.entries(changes)) {
      if (value === null || value === "") next.delete(name); else next.set(name, value);
    }
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
    setSelection({});
  }
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(requestUrl, { signal: controller.signal });
        const body = await response.json();
        const parsed = parseAdminProductListResponse(body);
        if (!response.ok || !parsed) throw new Error(body?.error || "Products could not be loaded.");
        if (!controller.signal.aborted) setSettled({ key, data: parsed });
      } catch (cause) {
        if (!controller.signal.aborted) setSettled({ key, data: null, error: cause instanceof Error ? cause.message : "Products could not be loaded." });
      }
    })();
    return () => controller.abort();
  }, [requestUrl, key]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function sort(field: AdminProductSortField) {
    updateUrl({ sortBy: field, sortOrder: sortBy === field && sortOrder === "asc" ? "desc" : "asc" });
  }
  const columns = useMemo<ColumnDef<AdminProductListItem>[]>(() => [
    {
      id: "select", enableHiding: false,
      header: ({ table }) => <Checkbox aria-label="Select all products on this page"
        checked={table.getIsAllPageRowsSelected()} indeterminate={table.getIsSomePageRowsSelected()}
        onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked)} />,
      cell: ({ row }) => <Checkbox aria-label={`Select ${row.original.name}`} checked={row.getIsSelected()}
        onCheckedChange={(checked) => row.toggleSelected(checked)} />,
    },
    {
      id: "name", enableHiding: false, header: () => <button className="catalog-sort" onClick={() => sort("name")}>Product <ArrowDownUpIcon size={13} /></button>,
      cell: ({ row }) => <button className="catalog-product" onClick={() => setQuickView(row.original)}>
        <ProductImage name={row.original.name} image={row.original.primaryImage} />
        <span><strong>{row.original.name}</strong><small>{row.original.skus?.join(", ") || row.original.slug}</small></span>
      </button>,
    },
    { id: "status", header: "Status", enableHiding: false, cell: ({ row }) => <span className={`catalog-status catalog-status--${row.original.status.toLowerCase()}`}>{label(row.original.status)}</span> },
    { id: "category", header: "Category", cell: ({ row }) => row.original.category?.name ?? "—" },
    { id: "collections", header: "Collections", cell: ({ row }) => row.original.collections.map((item) => item.name).join(", ") || "—" },
    { id: "price", enableHiding: false, header: () => <button className="catalog-sort" onClick={() => sort("price")}>Price <ArrowDownUpIcon size={13} /></button>, cell: ({ row }) => formatUsd(row.original.price) },
    { id: "stock", header: "Stock", cell: ({ row }) => row.original.availableStock ?? "—" },
    { id: "updated", header: () => <button className="catalog-sort" onClick={() => sort("updatedAt")}>Updated <ArrowDownUpIcon size={13} /></button>, cell: ({ row }) => date(row.original.updatedAt) },
    { id: "created", header: () => <button className="catalog-sort" onClick={() => sort("createdAt")}>Created <ArrowDownUpIcon size={13} /></button>, cell: ({ row }) => date(row.original.createdAt) },
    { id: "actions", enableHiding: false, header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => <DropdownMenu>
        <DropdownMenuTrigger className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label={`Actions for ${row.original.name}`}><EllipsisIcon /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="admin-product-actions-menu">
          <DropdownMenuItem onClick={() => setQuickView(row.original)}><EyeIcon /> Quick view</DropdownMenuItem>
          <DropdownMenuItem onClick={() => router.push(editUrl(row.original.id))}><ArrowUpRightIcon /> Edit product</DropdownMenuItem>
          <DropdownMenuItem onClick={() => {
            setSelection({ [row.original.id]: true });
            setBulkAction(row.original.status === "ARCHIVED" ? "restore" : "archive");
          }}>
            {row.original.status === "ARCHIVED" ? <><RotateCcwIcon /> Restore product</> : <><ArchiveIcon /> Archive product</>}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu> },
  // URL values used by the sort callbacks are dependencies.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [sortBy, sortOrder, params, pathname]);
  const visibility: VisibilityState = Object.fromEntries(hidden.filter(Boolean).map((id) => [id, false]));
  // TanStack Table manages its own memoization.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: data?.products ?? [], columns, getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id, manualPagination: true, manualSorting: true,
    state: { rowSelection: selection, columnVisibility: visibility }, onRowSelectionChange: setSelection,
  });
  const selectedIds = Object.keys(selection).filter((id) => selection[id]);
  const counts = data?.statusCounts;
  const countFor = (s: AdminProductStatusFilter) => counts
    ? s === "ALL" ? Object.values(counts).reduce((sum, count) => sum + (count ?? 0), 0) : counts[s] ?? 0
    : undefined;

  async function runBulk() {
    if (!bulkAction || !selectedIds.length) return;
    setBusy(true);
    const results = await Promise.all(selectedIds.map(async (id) => {
      try {
        if (bulkAction === "archive" || bulkAction === "restore" || bulkAction === "delete") {
          return (await submitProductStatusAction(id, bulkAction === "delete" ? "archive" : bulkAction)).ok;
        }
        const response = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: bulkAction }),
        });
        return response.ok;
      } catch { return false; }
    }));
    const succeeded = results.filter(Boolean).length;
    if (succeeded) toast.success(`${succeeded} product(s) updated.`);
    if (succeeded < results.length) toast.error(`${results.length - succeeded} product(s) could not be updated.`);
    setBusy(false); setBulkAction(null); setSelection({}); setRevision((n) => n + 1);
  }
  return (
    <section className="catalog-page" aria-labelledby="catalog-title">
      <div className="workspace-page-heading">
        <div><h2 id="catalog-title">Product catalog</h2><p>Manage products, availability and organization.</p></div>
      </div>
      <Tabs value={status} onValueChange={(value) => updateUrl({ status: value === "ALL" ? null : String(value) })}>
        <TabsList variant="line" className="catalog-tabs">
          {statuses.map((item) => <TabsTrigger value={item} key={item}>
            {item === "ALL" ? "All" : label(item)} <span className="catalog-tab-count">{countFor(item) ?? "—"}</span>
            {status === item && <motion.span className="catalog-tab-indicator" layoutId="catalog-status-indicator"
              transition={{ duration: reducedMotion ? 0 : 0.18 }} />}
          </TabsTrigger>)}
        </TabsList>
      </Tabs>
      <div className="catalog-panel">
        {attention && <div className="catalog-filter-notice">
          Showing {attention === "images" ? "products without images" : "products without available stock"}
          <Button variant="ghost" onClick={() => updateUrl({ attention: null })}>Clear filter</Button>
        </div>}
        <div className="catalog-toolbar">
          <label className="catalog-search"><SearchIcon size={16} aria-hidden="true" />
            <Input key={search} defaultValue={search} placeholder="Search products" aria-label="Search products"
              onChange={(event) => {
                const value = event.target.value;
                if (timer.current) clearTimeout(timer.current);
                timer.current = setTimeout(() => updateUrl({ search: value.trim() }), 300);
              }} />
          </label>
          <label className="catalog-sort-select">Sort
            <select value={`${sortBy}:${sortOrder}`} onChange={(event) => {
              const [field, order] = event.target.value.split(":") as [AdminProductSortField, AdminProductSortOrder];
              updateUrl({ sortBy: field, sortOrder: order });
            }}>
              {sortFields.flatMap((field) => (["asc", "desc"] as const).map((order) =>
                <option key={`${field}:${order}`} value={`${field}:${order}`}>{field === "updatedAt" ? "Updated" : field === "createdAt" ? "Created" : label(field)} · {order === "asc" ? "Ascending" : "Descending"}</option>))}
            </select>
          </label>
          <DropdownMenu>
            <DropdownMenuTrigger className={buttonVariants({ variant: "outline" })}><Columns3Icon /> Columns</DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {optionalColumns.map((id) => <DropdownMenuCheckboxItem key={id} checked={!hidden.includes(id)}
                onCheckedChange={(checked) => {
                  const next = new Set(hidden.filter(Boolean));
                  if (checked) next.delete(id); else next.add(id);
                  updateUrl({ hidden: [...next].join(",") }, false);
                }}>{label(id)}</DropdownMenuCheckboxItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {loading ? <div className="catalog-skeleton" role="status" aria-label="Loading products">
          {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-[52px] w-full" />)}
        </div> : error ? <div className="catalog-empty" role="alert"><p>{error}</p>
          <Button variant="outline" onClick={() => setRevision((n) => n + 1)}>Try again</Button></div> :
          !data?.products.length ? <div className="catalog-empty">
            <PackageIcon /><h3>{search || status !== "ALL" ? "No matching products" : "Your catalog is empty"}</h3>
            {search || status !== "ALL" || attention ? <Button variant="outline" onClick={() => updateUrl({ search: null, status: null, attention: null })}>Clear filters</Button> :
              <Button nativeButton={false} render={<Link href="/admin/products/new" />}><PlusIcon /> Add product</Button>}
          </div> :
            <div className="catalog-table-wrap">
              <Table className="catalog-table">
                <TableHeader>{table.getHeaderGroups().map((group) => <TableRow key={group.id}>
                  {group.headers.map((header) => <TableHead key={header.id}>{flexRender(header.column.columnDef.header, header.getContext())}</TableHead>)}
                </TableRow>)}</TableHeader>
                <TableBody>{table.getRowModel().rows.map((row) => <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                  {row.getVisibleCells().map((cell) => <TableCell key={cell.id} data-column={cell.column.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}
                </TableRow>)}</TableBody>
              </Table>
            </div>}
        {data && <div className="catalog-pagination">
          <span>{data.pagination.total.toLocaleString()} products · Page {page} of {Math.max(1, data.pagination.totalPages)}</span>
          <div><Button variant="outline" disabled={!data.pagination.hasPreviousPage} onClick={() => updateUrl({ page: String(page - 1) }, false)}>Previous</Button>
            <Button variant="outline" disabled={!data.pagination.hasNextPage} onClick={() => updateUrl({ page: String(page + 1) }, false)}>Next</Button></div>
        </div>}
      </div>
      {selectedIds.length > 0 && <div className="catalog-bulk">
        <strong>{selectedIds.length} selected</strong>
        <Button variant="secondary" onClick={() => setBulkAction("ACTIVE")}><CheckIcon /> Publish</Button>
        <Button variant="secondary" onClick={() => setBulkAction("DRAFT")}>Move to draft</Button>
        <Button variant="destructive" onClick={() => setBulkAction("delete")}>Delete</Button>
        {selectedIds.every((id) => data?.products.find((item) => item.id === id)?.status === "ARCHIVED") &&
          <Button variant="secondary" onClick={() => setBulkAction("restore")}><RotateCcwIcon /> Restore</Button>}
        <Button variant="ghost" onClick={() => setSelection({})}>Clear</Button>
      </div>}
      <Sheet open={quickView !== null} onOpenChange={(open) => { if (!open) setQuickView(null); }}>
        <SheetContent className="catalog-sheet">
          {quickView && <>
            <SheetHeader><SheetTitle>{quickView.name}</SheetTitle><SheetDescription>Product quick view</SheetDescription></SheetHeader>
            <div className="catalog-sheet__body">
              <ProductImage name={quickView.name} image={quickView.primaryImage} />
              <span className={`catalog-status catalog-status--${quickView.status.toLowerCase()}`}>{label(quickView.status)}</span>
              <dl><dt>Price</dt><dd>{formatUsd(quickView.price)}</dd><dt>Category</dt><dd>{quickView.category?.name ?? "Uncategorized"}</dd>
                <dt>Collections</dt><dd>{quickView.collections.map((item) => item.name).join(", ") || "—"}</dd>
                <dt>Available stock</dt><dd>{quickView.availableStock ?? "—"}</dd><dt>Updated</dt><dd>{date(quickView.updatedAt)}</dd></dl>
            </div>
            <SheetFooter><Button nativeButton={false} render={<Link href={editUrl(quickView.id)} />}>Edit product <ArrowUpRightIcon /></Button></SheetFooter>
          </>}
        </SheetContent>
      </Sheet>
      <AlertDialog open={bulkAction !== null} onOpenChange={(open) => { if (!open && !busy) setBulkAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{bulkAction === "delete" ? "Delete" : bulkAction === "archive" ? "Archive" : bulkAction === "restore" ? "Restore" : bulkAction === "ACTIVE" ? "Publish" : "Move to draft"} {selectedIds.length} product(s)?</AlertDialogTitle>
            <AlertDialogDescription>{selectedIds.map((id) => data?.products.find((item) => item.id === id)?.name ?? id).join(", ")}
              {bulkAction === "delete" && ". Deleted products are archived and can be restored."}
            </AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button variant={bulkAction === "archive" || bulkAction === "delete" ? "destructive" : "default"} disabled={busy} onClick={() => void runBulk()}>{busy ? "Updating…" : "Confirm"}</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
