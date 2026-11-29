<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicBusinessResource extends JsonResource
{
    /**
     * Transform a business for unauthenticated marketplace browsing.
     *
     * Only public storefront fields are exposed. Payment details, capital,
     * settings and other merchant-private data are intentionally omitted.
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'business_name' => $this->business_name,
            'name' => $this->name,
            'business_code' => $this->business_code,
            'code' => $this->business_code,
            'business_type' => $this->business_type,
            'business_category' => $this->business_category,
            'region' => $this->region,
            'district' => $this->district,
            'ward' => $this->ward,
            'street' => $this->street,
            'road' => $this->road,
            'working_days' => $this->working_days,
            'working_hours' => $this->working_hours,
            'logo' => $this->logo,
            'logo_url' => $this->logo_url,
            'products_count' => $this->whenCounted('products'),
            'products' => $this->whenLoaded('products', function () {
                return PublicProductResource::collection($this->products);
            }),
        ];
    }
}
