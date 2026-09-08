/** Demo Mode: server POS stock helpers disabled (client uses demoStore). */
export async function fetchPosStockServer(): Promise<never> {
  throw new Error('Demo Mode: server POS stock disabled')
}
