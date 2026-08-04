// src/modules/purchase-orders/vendor.service.mts

import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { prisma } from "@/lib/prisma.mts";
import { generateVendorCode } from "@/utils/generateEntityNo.mts";
import { vendorRepository } from "./repository.mts";
import type { IVendor, PaginatedVendors } from "./interface.mts";
import type {
  CreateVendorDtoType,
  UpdateVendorDtoType,
  VendorListQueryDtoType,
} from "./dto.mts";

class VendorService {
  async list(query: VendorListQueryDtoType): Promise<PaginatedVendors> {
    return vendorRepository.findAll(query);
  }

  async getById(id: string): Promise<IVendor> {
    const vendor = await vendorRepository.findById(id);
    if (!vendor) throw new AppError("Vendor not found", 404);
    return vendor;
  }

  async create(dto: CreateVendorDtoType, _actor: JWTPayload): Promise<IVendor> {
    let code = dto.code?.trim() ? dto.code.trim().toUpperCase() : null;

    if (code) {
      const conflict = await vendorRepository.findByCode(code);
      if (conflict) throw new AppError("Vendor code already in use", 409);
    } else {
      code = await prisma.$transaction(async (tx) => generateVendorCode(tx));
      // Extremely unlikely collision if manual codes overlap the sequence
      const conflict = await vendorRepository.findByCode(code);
      if (conflict) {
        code = await prisma.$transaction(async (tx) => generateVendorCode(tx));
      }
    }

    return vendorRepository.create({
      name: dto.name,
      code,
      contactName: dto.contactName ?? null,
      phone: dto.phone ?? null,
      email: dto.email ?? null,
      gstNumber: dto.gstNumber ?? null,
      address: dto.address ?? null,
      city: dto.city ?? null,
      state: dto.state ?? null,
      pincode: dto.pincode ?? null,
    });
  }

  async update(
    id: string,
    dto: UpdateVendorDtoType,
    _actor: JWTPayload,
  ): Promise<IVendor> {
    await this.getById(id);

    return vendorRepository.update(id, {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.contactName !== undefined && {
        contactName: dto.contactName ?? null,
      }),
      ...(dto.phone !== undefined && { phone: dto.phone ?? null }),
      ...(dto.email !== undefined && { email: dto.email ?? null }),
      ...(dto.gstNumber !== undefined && { gstNumber: dto.gstNumber ?? null }),
      ...(dto.address !== undefined && { address: dto.address ?? null }),
      ...(dto.city !== undefined && { city: dto.city ?? null }),
      ...(dto.state !== undefined && { state: dto.state ?? null }),
      ...(dto.pincode !== undefined && { pincode: dto.pincode ?? null }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
    });
  }

  async softDelete(id: string, _actor: JWTPayload): Promise<IVendor> {
    await this.getById(id);
    return vendorRepository.softDelete(id);
  }
}

export default new VendorService();
