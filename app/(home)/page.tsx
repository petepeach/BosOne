import { Suspense } from "react";
import { Opening } from "@/components/home/opening";
import { OpenGroups } from "@/components/home/open-groups";
import { Recommended, RecommendedLoading } from "@/components/home/recommended";
import { Organize } from "@/components/home/organize";
import { Services } from "@/components/home/services";
import { NearProvider } from "@/components/near";
import "../home.css";

export default function HomePage() {
  return (
    <NearProvider>
      <Opening />
      <Services />
      <Suspense fallback={<RecommendedLoading />}>
        <Recommended />
      </Suspense>
      {/* Nothing in its place while loading: it is not there when no group has room */}
      <Suspense>
        <OpenGroups />
      </Suspense>
      <Organize />
    </NearProvider>
  );
}
