import { iconImage } from "@/lib/icon-image";

export const dynamicParams = false;
export const generateStaticParams = () => [{ size: "192" }, { size: "512" }];

export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  return iconImage(Number((await params).size));
}
