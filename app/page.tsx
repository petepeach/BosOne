import { Suspense } from "react";
import { Opening } from "@/components/home/opening";
import { Recommended, RecommendedLoading } from "@/components/home/recommended";
import { Services } from "@/components/home/services";
import { NearProvider } from "@/components/near";
import "./home.css";

export default function HomePage() {
  return (
    <NearProvider>
      <Opening />
      <Services />
      <Suspense fallback={<RecommendedLoading />}>
        <Recommended />
      </Suspense>
    </NearProvider>
  );
}
