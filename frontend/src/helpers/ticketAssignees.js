export const TECH_ASSIGNEE_PREFIX = "tech:";
export const USER_ASSIGNEE_PREFIX = "user:";

export function toAssigneeValue(type, id) {
  if (!id) return null;
  return type === "USER"
    ? `${USER_ASSIGNEE_PREFIX}${id}`
    : `${TECH_ASSIGNEE_PREFIX}${id}`;
}

export function assignmentToValue(assignment) {
  if (assignment?.userId) return toAssigneeValue("USER", assignment.userId);
  if (assignment?.technicianId) {
    return toAssigneeValue("TECHNICIAN", assignment.technicianId);
  }
  return null;
}

export function assignmentDisplayName(assignment) {
  if (assignment?.user?.name) return `${assignment.user.name} (Super Admin)`;
  if (assignment?.technician?.fullName) {
    return `${assignment.technician.fullName} (Technician)`;
  }
  return "Unknown";
}

export function assignmentPerson(assignment) {
  if (assignment?.user) {
    return {
      name: assignment.user.name,
      email: assignment.user.email,
      subtitle: "Super Admin",
      type: "USER",
    };
  }
  if (assignment?.technician) {
    return {
      name: assignment.technician.fullName,
      email: assignment.technician.email,
      subtitle: assignment.technician.techId
        ? `Technician · #${assignment.technician.techId}`
        : "Technician",
      type: "TECHNICIAN",
    };
  }
  return { name: "Unknown", email: null, subtitle: "", type: null };
}

export function parseAssigneeValues(values) {
  const technicianIds = [];
  const userIds = [];
  for (const raw of values ?? []) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    if (raw.startsWith(USER_ASSIGNEE_PREFIX)) {
      userIds.push(raw.slice(USER_ASSIGNEE_PREFIX.length));
    } else if (raw.startsWith(TECH_ASSIGNEE_PREFIX)) {
      technicianIds.push(raw.slice(TECH_ASSIGNEE_PREFIX.length));
    }
  }
  return { technicianIds, userIds };
}
