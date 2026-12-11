import AvisoDemo from "@/components/AvisoDemo";

export default function LayoutLogin({ children }: LayoutProps<"/login">) {
  return (
    <>
      <AvisoDemo />
      {children}
    </>
  );
}
