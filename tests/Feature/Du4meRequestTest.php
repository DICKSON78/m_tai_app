<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\Du4meRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class Du4meRequestTest extends TestCase
{
    use RefreshDatabase;

    public function test_customer_can_create_and_confirm_du4me_request(): void
    {
        Storage::fake('public');
        $user = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $create = $this->actingAs($user)->post('/api/personal/du4me', [
            'title' => 'Nunua maziwa',
            'description' => '2 lita',
            'attachment' => UploadedFile::fake()->create('list.pdf', 100, 'application/pdf'),
        ], ['Accept' => 'application/json']);

        $create->assertStatus(201);
        $id = $create->json('data.id');
        $this->assertDatabaseHas('du4me_requests', ['id' => $id, 'status' => 'requested', 'user_id' => $user->id]);

        $this->actingAs($user)
            ->postJson("/api/personal/du4me/{$id}/confirm")
            ->assertOk()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertNotNull(Du4meRequest::find($id)->receiver_confirmed_at);
    }

    public function test_owner_cannot_confirm_but_can_mark_delivered(): void
    {
        $owner = User::factory()->create(['role' => 'business_owner', 'is_active' => true]);
        $business = Business::factory()->create(['user_id' => $owner->id]);
        $customer = User::factory()->create(['role' => 'customer', 'is_active' => true]);

        $req = Du4meRequest::create([
            'user_id' => $customer->id,
            'business_id' => $business->id,
            'title' => 'Buy soap',
            'status' => 'requested',
        ]);

        $this->actingAs($owner)
            ->postJson("/api/owner/du4me/{$req->id}/status", ['status' => 'delivered'])
            ->assertOk()
            ->assertJsonPath('data.status', 'delivered');

        // owner cannot confirm - confirm endpoint is requester-only
        $this->actingAs($owner)
            ->postJson("/api/personal/du4me/{$req->id}/confirm")
            ->assertStatus(403);
    }
}
