import cdek from './cdek.js'

const CDEK_INSURANCE_RATE = 0.0075

export function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100
}

export function addInsuranceToCalculation(result, declaredValue) {
  const normalizedDeclaredValue = Math.max(0, Number(declaredValue) || 0)
  const baseDeliveryPrice = Math.max(0, Number(
    result?.total_sum ?? result?.total_price ?? result?.delivery_sum ?? 0
  ) || 0)
  const insurancePrice = roundMoney(normalizedDeclaredValue * CDEK_INSURANCE_RATE)

  return {
    ...result,
    base_delivery_sum: roundMoney(baseDeliveryPrice),
    insurance_sum: insurancePrice,
    insurance_rate: CDEK_INSURANCE_RATE,
    declared_value: roundMoney(normalizedDeclaredValue),
    total_sum: roundMoney(baseDeliveryPrice + insurancePrice)
  }
}

export async function quoteCdekDelivery({ declared_value, ...params }, carrier = cdek) {
  const result = await carrier.calculateDeliveryWithDestinationTariff(params)
  return addInsuranceToCalculation(result, declared_value)
}
