import ResultsTable from "@/components/ResultsTable";
import { requirePage } from "@/lib/auth";
import { listItems } from "@/lib/items";

export const dynamic = "force-dynamic";

export default async function ResultsPage() {
  const user = await requirePage(["staff", "reviewer"]);
  const items = await listItems(user);
  return (
    <>
      <h1>ผลการนับขวด {user.role === "reviewer" ? "· ทุกเขต" : user.unit === "U1" ? "· เขตเหนือ (U1)" : "· เขตใต้ (U2)"}</h1>
      <ResultsTable initial={items} canOverride={user.role === "reviewer"} />
    </>
  );
}
