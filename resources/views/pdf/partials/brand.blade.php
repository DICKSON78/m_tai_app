{{--
 | Document header, left side: the M-TAI logo, then the business's own
 | name and contact details ($brand: name, address, phone, email, code).
--}}
@php
    $brandLines = collect([
        $brand['address'] ?? null,
        collect([$brand['phone'] ?? null, $brand['email'] ?? null])->filter(fn ($p) => filled($p))->join(' · '),
        filled($brand['code'] ?? null) ? 'Shop code: '.$brand['code'] : null,
    ])->filter(fn ($l) => filled($l));
@endphp
<img src="data:image/png;base64,{{ \App\Helpers\Branding::logoDataUri() }}" alt="M-TAI">
<h2 class=co>{{ $brand['name'] ?? 'M-TAI' }}</h2>
@if ($brandLines->isNotEmpty())<p>{!! $brandLines->map(fn ($l) => e($l))->join('<br>') !!}</p>@endif
