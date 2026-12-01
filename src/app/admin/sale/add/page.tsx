import React from "react";
import SaleForm from "../components/SaleForm";
import ProtectedRoute from "@/components/ProtectedRoute";

export const metadata = { title: "Create" };

const AddSale = () => {
  return (
    <ProtectedRoute moduleName="Sale">
      <SaleForm mode="add" />
    </ProtectedRoute>
  );
};

export default AddSale;
