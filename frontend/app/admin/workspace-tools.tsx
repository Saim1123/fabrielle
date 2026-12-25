"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LayoutDashboardIcon, FolderIcon, FolderOpenIcon, MoonIcon, PackageIcon, SearchIcon, SettingsIcon, SunIcon, UserIcon } from "lucide-react";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { parseAdminProductListResponse } from "@/lib/admin-product-listing.mts";

export const workspaceNavigation = [
  { label: "Overview", href: "/admin", icon: LayoutDashboardIcon },
  { label: "Products", href: "/admin/products", icon: PackageIcon },
  { label: "Categories", href: "/admin/categories", icon: FolderIcon },
  { label: "Collections", href: "/admin/collections", icon: FolderOpenIcon },
  { label: "Settings", href: "/admin/settings", icon: SettingsIcon },
] as const;

const themeKey = "fabrielle-admin-theme";
function subscribeTheme(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(themeKey, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(themeKey, callback);
  };
}
function readTheme() {
  try { return localStorage.getItem(themeKey) === "dark" ? "dark" : "light"; }
  catch { return "light"; }
}
export function useAdminTheme() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "light");
  function toggleTheme() {
    try { localStorage.setItem(themeKey, theme === "light" ? "dark" : "light"); } catch { return; }
    window.dispatchEvent(new Event(themeKey));
  }
  return { theme, toggleTheme };
}

type SearchProduct = { id: string; name: string };
export function WorkspaceCommand() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<SearchProduct[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (!open || !query.trim()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ search: query.trim(), limit: "6" });
        const response = await fetch(`/api/admin/products?${params}`, { signal: controller.signal });
        const data = parseAdminProductListResponse(await response.json());
        if (!response.ok || !data) throw new Error("Search unavailable");
        if (!controller.signal.aborted) { setProducts(data.products); setFailed(false); }
      } catch {
        if (!controller.signal.aborted) { setProducts([]); setFailed(true); }
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, query]);
  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) { setQuery(""); setProducts([]); setFailed(false); }
  }
  function go(href: string) { changeOpen(false); router.push(href); }
  return (
    <>
      <button className="workspace-search" type="button" onClick={() => changeOpen(true)}>
        <SearchIcon size={16} aria-hidden="true" /><span>Search workspace</span><kbd>⌘ / Ctrl K</kbd>
      </button>
      <CommandDialog open={open} onOpenChange={changeOpen} title="Search workspace" description="Jump to a page or find a product." >
        <CommandInput placeholder="Search pages and products…" value={query} onValueChange={(value) => { setQuery(value); setProducts([]); setFailed(false); }} />
        <CommandList>
          <CommandEmpty>{failed ? "Product search is unavailable." : "No results found."}</CommandEmpty>
          <CommandGroup heading="Pages">
            {workspaceNavigation.map(({ label, href, icon: Icon }) => (
              <CommandItem key={href} value={label} onSelect={() => go(href)}><Icon />{label}</CommandItem>
            ))}
          </CommandGroup>
          {query.trim() && products.length > 0 && <CommandGroup heading="Products">
            {products.map((product) => <CommandItem key={product.id} value={`product ${product.name} ${product.id}`}
              onSelect={() => go(`/admin/products/editor?productId=${encodeURIComponent(product.id)}`)}>
              <PackageIcon />{product.name}
            </CommandItem>)}
          </CommandGroup>}
        </CommandList>
      </CommandDialog>
    </>
  );
}

export function WorkspaceProfile({ name, email, role, collapsed }: {
  name: string; email: string; role: string; collapsed: boolean;
}) {
  const { theme, toggleTheme } = useAdminTheme();
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "A";
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="workspace-profile" aria-label="Open account menu">
        <span className="workspace-profile__avatar">{initials}</span>
        {!collapsed && <span className="workspace-profile__identity"><strong>{name}</strong><small>{role}</small></span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/account")}><UserIcon />Account</DropdownMenuItem>
        <DropdownMenuItem onClick={toggleTheme}>{theme === "dark" ? <SunIcon /> : <MoonIcon />}
          {theme === "dark" ? "Use light theme" : "Use dark theme"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
