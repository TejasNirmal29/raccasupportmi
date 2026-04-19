import React from "react";
import AppLayout from "@layouts/index";
import UpdateTicketForm from "@components/UpdateTicketForm";
export default function TechnicianUpdateStatus() {
  return (
    <AppLayout>
      <UpdateTicketForm
        backPath="/technician/all-calls"
        redirectPath="/technician/all-calls"
      />
    </AppLayout>
  );
}
