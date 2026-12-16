import { notFound } from "next/navigation";

import PrimitivesDemo from "./primitives-demo";

export default function DevUiPage() {
  if (process.env.INTERNSYNC_DEV_UI !== "1") {
    notFound();
  }

  return <PrimitivesDemo />;
}