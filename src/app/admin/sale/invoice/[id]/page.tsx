import React from "react";
import ProtectedRoute from "@/components/ProtectedRoute";
import SaleInvoice from "../../components/SaleInvoice";
import PageBreadcrumb from "@/components/PageBreadcrumb";

export const metadata = { title: "Tax Invoice" };

const SaleInvoicePage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const resolvedParams = await params;
  return (
    <ProtectedRoute moduleName="Sale">
      <div className="no-print">
        <PageBreadcrumb title="Tax Invoice" subtitle="Sale" />
      </div>
      <SaleInvoice saleId={resolvedParams.id} standalone={true} />
    </ProtectedRoute>
  );
};

export default SaleInvoicePage;
