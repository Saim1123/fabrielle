import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { StorefrontAnnouncement, StorefrontFooter, StorefrontHeader } from "@/app/storefront-chrome";
import LoginForm from "@/app/login/login-form";
import StorefrontImage from "@/app/storefront-image";
import { getGoogleOAuthEnvironment, isGoogleOAuthConfigured } from "@/lib/google-oauth.mts";
import { getAccountCustomer, getAccountUser } from "./account-data";
import { deleteAddress, saveAddress, saveProfile } from "./actions";
import SignOut from "./sign-out";
import "./account.css";

export const metadata: Metadata = { title: "My account", robots: { index: false, follow: false } };

const sections = ["overview", "profile", "addresses", "orders"] as const;
type Section = typeof sections[number];
const labels: Record<Section, string> = { overview: "Overview", profile: "Profile", addresses: "Addresses", orders: "Orders" };

function Field({ name, label, value, required, autoComplete }: { name: string; label: string; value?: string; required?: boolean; autoComplete?: string }) {
  return <label className="account-field">{label}<input name={name} defaultValue={value} required={required} maxLength={name === "postalCode" ? 32 : 120} autoComplete={autoComplete} /></label>;
}

function money(amount: { toString(): string }, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(Number(amount.toString()));
}

async function AccountContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  let user;
  try {
    user = await getAccountUser();
  } catch {
    return <main className="account-page account-error"><p className="storefront-eyebrow">Fabrielle · Customer account</p><h1>Account details are temporarily unavailable.</h1><p role="alert">Please try again shortly.</p><Link href="/account">Try again</Link></main>;
  }
  if (!user) return <main className="account-page account-entry"><div className="account-entry__card">
    <div className="account-entry__art">
      <StorefrontImage src="https://images.unsplash.com/photo-1719266316951-167a6ee11423?auto=format&fit=crop&fm=jpg&ixlib=rb-4.1.0&q=78&w=1200" alt="Editorial portrait in a traditional sari" fallbackLabel="Fabrielle" fallbackStyle="editorial" className="account-entry__photo" sizes="(max-width: 700px) 100vw, 420px" priority />
      <a className="account-entry__credit" href="https://unsplash.com/photos/a-woman-in-a-sari-smiling-for-the-camera-9n8cCXM7Ti4" target="_blank" rel="noreferrer">Photo: Subhra Jyoti Paul / Unsplash</a>
    </div>
    <div className="account-signin">
      <p className="storefront-eyebrow">Customer account</p><h1>Sign in or join us</h1>
      <p className="account-signin__intro">Sign in or create an account to save your details, manage addresses and keep track of your orders.</p>
      {(await searchParams).message === "signin-error" && <p className="account-signin__alert" role="alert">Sign-in could not be completed. Please try again.</p>}
      <LoginForm callbackURL="/account" errorCallbackURL="/account?message=signin-error" googleConfigured={isGoogleOAuthConfigured(getGoogleOAuthEnvironment())} />
      <Link href="/collections">← Continue shopping</Link>
    </div>
  </div></main>;

  const params = await searchParams;
  const section: Section = sections.find((item) => item === params.section) ?? "overview";
  let customer;
  try {
    customer = await getAccountCustomer(user.email);
  } catch {
    return <main className="account-page account-error"><p className="storefront-eyebrow">Fabrielle · Customer account</p><h1>Account details are temporarily unavailable.</h1><p role="alert">Please try again shortly.</p><Link href="/account">Try again</Link></main>;
  }
  const message = params.message === "saved" ? "Changes saved." : params.message === "removed" ? "Address removed." : params.message === "invalid" ? "Please check the required fields and try again." : null;
  return <main className="account-page">
    <header className="account-heading"><p className="storefront-eyebrow">Fabrielle · Customer account</p><h1>My account</h1><p>Welcome, {user.name}.</p></header>
    <div className="account-layout">
      <nav className="account-nav" aria-label="Account navigation">
        {sections.map((item) => <Link key={item} href={`/account?section=${item}`} aria-current={section === item ? "page" : undefined}>{labels[item]}</Link>)}
        <SignOut />
      </nav>
      <div className="account-panel">
        {message && <p className="account-message" role="status">{message}</p>}
        {section === "overview" && <><h2>Account overview</h2><p>Manage your details and keep track of your orders.</p>
          <div className="account-cards">{sections.filter((item) => item !== "overview").map((item) => <Link key={item} href={`/account?section=${item}`}><strong>{labels[item]}</strong><span>View {labels[item].toLowerCase()} →</span></Link>)}</div>
        </>}
        {section === "profile" && <><h2>Profile</h2><p>Email: {user.email}</p>
          <form action={saveProfile} className="account-form">
            <Field name="firstName" label="First name" value={customer?.firstName ?? user.name} required autoComplete="given-name" />
            <Field name="lastName" label="Last name" value={customer?.lastName ?? ""} autoComplete="family-name" />
            <Field name="phone" label="Phone (optional)" value={customer?.phone ?? ""} autoComplete="tel" />
            <button type="submit">Save profile</button>
          </form></>}
        {section === "addresses" && <><h2>Saved addresses</h2>
          {customer?.addresses.length ? <div className="account-cards">{customer.addresses.map((address) => <div key={address.id}>
            <strong>{address.fullName}</strong><p>{address.addressLine1}<br />{address.addressLine2 && <>{address.addressLine2}<br /></>}{address.city}{address.state ? `, ${address.state}` : ""} {address.postalCode}<br />{address.country}<br />{address.phone}</p>
            <form action={deleteAddress}><input type="hidden" name="id" value={address.id} /><button type="submit">Remove address</button></form>
          </div>)}</div> : <p>No saved addresses yet.</p>}
          <h3>Add an address</h3><form action={saveAddress} className="account-form">
            <Field name="fullName" label="Full name" value={user.name} required autoComplete="name" />
            <Field name="phone" label="Phone" value={customer?.phone ?? ""} required autoComplete="tel" />
            <Field name="addressLine1" label="Address line 1" required autoComplete="address-line1" />
            <Field name="addressLine2" label="Address line 2 (optional)" autoComplete="address-line2" />
            <Field name="city" label="City" required autoComplete="address-level2" />
            <Field name="state" label="State or province (optional)" autoComplete="address-level1" />
            <Field name="postalCode" label="Postal code (optional)" autoComplete="postal-code" />
            <Field name="country" label="Country" required autoComplete="country-name" />
            <button type="submit">Save address</button>
          </form></>}
        {section === "orders" && <><h2>Order history</h2>
          {customer?.orders.length ? <div className="account-cards">{customer.orders.map((order) => <details key={order.id}>
            <summary>Order {order.orderNumber} · {money(order.total, order.currency)}</summary>
            <p>{order.createdAt.toLocaleDateString("en-US", { dateStyle: "medium" })} · {order.status} · Payment {order.paymentStatus}</p>
            <ul>{order.items.map((item, index) => <li key={index}>{item.productName} · {item.sizeLabel} · Qty {item.quantity} · {money(item.total, order.currency)}</li>)}</ul>
          </details>)}</div> : <><p>You have no orders yet.</p><Link href="/collections">Explore the collection →</Link></>}
        </>}
      </div>
    </div>
  </main>;
}

export default function AccountPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <div className="storefront-shell"><StorefrontAnnouncement /><StorefrontHeader />
    <Suspense fallback={<main className="account-page" role="status">Loading your account…</main>}><AccountContent {...props} /></Suspense>
    <StorefrontFooter /></div>;
}
