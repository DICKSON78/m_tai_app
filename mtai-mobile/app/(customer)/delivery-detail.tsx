import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Delivery details are a bottom sheet over Deliveries. Links and notifications
 * that still point here (/delivery-detail?id=…) open Deliveries with that sheet.
 */
export default function DeliveryDetailRoute() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  return <Redirect href={id ? { pathname: '/(customer)/deliveries', params: { open: id } } : '/(customer)/deliveries'} />;
}
