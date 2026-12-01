import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./slices/authSlice";
import groupReducer from "@/redux/slices/admin/groupSlice";
import permissionReducer from "@/redux/slices/admin/permissionSlice";
import groupAccessReducer from "@/redux/slices/admin/groupAccessSlice";
import userReducer from "./slices/admin/userSlice";
import activityReducer from "./slices/admin/activitySlice";
import emailTemplateReducer from "./slices/admin/emailTemplateSlice";
import smsTemplateReducer from "./slices/admin/smsTemplateSlice";
import frontendUserReducer from "./slices/frontEnd/userSlice";
import pageReducer from "./slices/admin/pageSlice";
import widgetReducer from "./slices/admin/widgetSlice";
import categoryReducer from "./slices/admin/categorySlice";
import serviceReducer from "./slices/admin/serviceSlice";
import partyReducer from "./slices/admin/partySlice";
import subcategoryReducer from "./slices/admin/subcategorySlice";
import countriesReducer from "./slices/admin/countriesSlice";
import stateReducer from "./slices/admin/stateSlice";
import cityReducer from "./slices/admin/citySlice";
import currencyReducer from "./slices/admin/currencySlice";
import unitReducer from "./slices/admin/unitSlice";
import purchaseReducer from "./slices/admin/purchaseSlice";
import taxrateReducer from "./slices/admin/taxrateSlice";
import financialYearReducer from "./slices/admin/financialYearSlice";
import purchaseorderReducer from "./slices/admin/purchaseorderSlice";
import saleorderReducer from "./slices/admin/saleorderSlice";
import saleReducer from "./slices/admin/saleSlice";

export const store = configureStore({
  reducer: {
    sale: saleReducer,
    saleorder: saleorderReducer,
    purchaseorder: purchaseorderReducer,
    financialYear: financialYearReducer,
    taxrate: taxrateReducer,
    purchase: purchaseReducer,
    unit: unitReducer,
    currency: currencyReducer,
    city: cityReducer,
    state: stateReducer,
    countries: countriesReducer,
    subcategory: subcategoryReducer,
    party: partyReducer,
    service: serviceReducer,
    Service: serviceReducer,
    category: categoryReducer,
    widget: widgetReducer,
    page: pageReducer,
    auth: authReducer,
    groups: groupReducer,
    permissions: permissionReducer,
    groupAccess: groupAccessReducer,
    users: userReducer,
    activities: activityReducer,
    emailTemplates: emailTemplateReducer,
    smsTemplates: smsTemplateReducer,
    frontendUser: frontendUserReducer,
  },
  devTools: process.env.NODE_ENV !== "production",
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
