// src/modules/org-roles/router.mts

import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  ActorOverridesDto,
  ActorPermQueryDto,
  AssignActorRoleDto,
  CreateOrgRoleDto,
  IdParamDto,
  OrgRoleListQueryDto,
  UpdateOrgRoleDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN"));

router.get(
  "/meta",
  requireModulePermission(AppModule.ROLES, "view"),
  asyncHandler(controller.getMeta),
);

router.get(
  "/assignments/effective",
  requireModulePermission(AppModule.ROLES, "view"),
  validate(ActorPermQueryDto, "query"),
  asyncHandler(controller.getActorEffective),
);

router.put(
  "/assignments/role",
  requireModulePermission(AppModule.ROLES, "edit"),
  validate(AssignActorRoleDto),
  asyncHandler(controller.assignRole),
);

router.put(
  "/assignments/overrides",
  requireModulePermission(AppModule.ROLES, "edit"),
  validate(ActorOverridesDto),
  asyncHandler(controller.setOverrides),
);

router.get(
  "/",
  requireModulePermission(AppModule.ROLES, "view"),
  validate(OrgRoleListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.post(
  "/",
  requireModulePermission(AppModule.ROLES, "create"),
  validate(CreateOrgRoleDto),
  asyncHandler(controller.create),
);

router.get(
  "/:id/assignees",
  requireModulePermission(AppModule.ROLES, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.listAssignees),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.ROLES, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireModulePermission(AppModule.ROLES, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateOrgRoleDto),
  asyncHandler(controller.update),
);

router.post(
  "/:id/assign-everyone",
  requireModulePermission(AppModule.ROLES, "edit"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.assignToEveryone),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.deactivate),
);

export default router;
