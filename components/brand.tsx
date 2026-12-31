import Image from "next/image";
import Link from "next/link";

export function Brand({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`brand ${className}`} aria-label="BOS หน้าแรก">
      <Image src="/panda-face.svg" alt="" width={42} height={33} unoptimized />
      BOS
    </Link>
  );
}
