import React from "react";
import SaleForm from "../../components/SaleForm";
import ProtectedRoute from "@/components/ProtectedRoute";

export const metadata = { title: "Edit Sale" };

const EditSale = async ({ params }: { params: Promise<{ id: string }> }) => {
  const resolvedParams = await params;
  return (
    <ProtectedRoute moduleName="Sale">
      <SaleForm mode="edit" recordId={resolvedParams.id} />
    </ProtectedRoute>
  );
};

export default EditSale;
