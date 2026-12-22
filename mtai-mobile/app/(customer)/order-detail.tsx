import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Order details are a bottom sheet over My Orders. Links and notifications
 * that still point here (/order-detail?id=…) open My Orders with that sheet.
 */
export default function OrderDetailRoute() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  return <Redirect href={id ? { pathname: '/(customer)/orders', params: { open: id } } : '/(customer)/orders'} />;
}
