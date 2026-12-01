import PageBreadcrumb from "@/components/PageBreadcrumb";
import { Metadata } from "next";
import { Col, Row } from "react-bootstrap";
import SaleListContent from "./components/SaleListContent";
import ProtectedRoute from "@/components/ProtectedRoute";

export const metadata: Metadata = { title: "Sale List" };

const Page = () => {
  return (
    <ProtectedRoute moduleName="Sale">
      <PageBreadcrumb title="List" subtitle="Sale" />
      <Row>
        <Col xs={12}>
          <SaleListContent />
        </Col>
      </Row>
    </ProtectedRoute>
  );
};

export default Page;
