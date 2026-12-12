-- Lixeira do "Histórico de compras": o comprador cancela uma compra que ainda aguarda pagamento.
--
-- O cliente não escreve em `itinerary_sales` (só a service role), então o cancelamento passa
-- por esta função: muda o pedido `pending` do próprio usuário para `expired`, o mesmo status
-- de uma cobrança abandonada — some do histórico e não conta em nenhuma métrica.
--
-- Se o comprador ainda pagar o Pix já gerado antes de ele vencer no banco, o webhook conclui a
-- venda normalmente (finalize_sale aceita `expired`): ninguém paga sem receber o roteiro.

CREATE OR REPLACE FUNCTION public.cancel_pending_purchase(p_sale_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  UPDATE public.itinerary_sales
     SET status = 'expired'
   WHERE id = p_sale_id
     AND buyer_id = v_uid
     AND status = 'pending';

  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cancel_pending_purchase(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_pending_purchase(uuid) TO authenticated;
