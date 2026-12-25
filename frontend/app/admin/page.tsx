import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";

import { OverviewDashboard, OverviewLoading } from "./overview-dashboard";
import { getOverviewData } from "./overview-data";

export const metadata: Metadata = { title: "Overview" };

async function DashboardContent() {
  await io();
  const data = await getOverviewData();
  return <OverviewDashboard data={data} />;
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<OverviewLoading />}>
      <DashboardContent />
    </Suspense>
  );
}
