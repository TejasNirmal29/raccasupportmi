import React from "react";
import AppLayout from "@layouts/index";
import UpdateTicketForm from "@components/UpdateTicketForm";

export default function AdminUpdateStatus() {
  return (
    <AppLayout>
      <UpdateTicketForm 
        backPath="/super-admin/all-calls" 
        redirectPath="/super-admin/all-calls" 
      />
    </AppLayout>
  );
}