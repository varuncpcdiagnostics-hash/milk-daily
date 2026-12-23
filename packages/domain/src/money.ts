/**
 * Integer paise money arithmetic — zero floating point operations.
 */
export function serializePaise(paise: bigint): string {
  return paise.toString(10);
}

export function parsePaise(value: string | bigint | number): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      throw new Error(`Expected integer paise, received float: ${value}`);
    }
    return BigInt(value);
  }
  if (!/^-?\d+$/.test(value)) {
    throw new Error(`Invalid paise string: ${value}`);
  }
  return BigInt(value);
}

export function computeLineTotalPaise(params: {
  unitPricePaise: bigint;
  quantity: number;
  discountPaise?: bigint;
  taxRateBps?: number;
}): {
  subtotalPaise: bigint;
  discountPaise: bigint;
  taxPaise: bigint;
  totalPaise: bigint;
} {
  if (!Number.isInteger(params.quantity) || params.quantity < 0) {
    throw new Error('Quantity must be a non-negative integer');
  }
  const subtotalPaise = params.unitPricePaise * BigInt(params.quantity);
  const rawDiscount = params.discountPaise ?? 0n;
  const discountPaise = rawDiscount > subtotalPaise ? subtotalPaise : rawDiscount;
  const taxable = subtotalPaise - discountPaise;
  const bps = BigInt(params.taxRateBps ?? 0);
  const taxPaise = (taxable * bps + 5000n) / 10000n;
  const totalPaise = taxable + taxPaise;

  return { subtotalPaise, discountPaise, taxPaise, totalPaise };
}
