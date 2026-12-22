<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Services\PushSender;
use Illuminate\Support\Facades\Log;

class UserNotification extends Model
{
    use HasFactory;

    protected $table = 'user_notifications';

    protected $fillable = [
        'user_id', 'title', 'message', 'type', 'link', 'is_read', 'read_at',
    ];

    protected static function booted(): void
    {
        // Every inbox item also rings the person's phone (sound + banner), for every role.
        // Sent after the response so saving a notification never waits on FCM.
        static::created(function (UserNotification $notification) {
            \Illuminate\Support\defer(function () use ($notification) {
                try {
                    if ($user = $notification->user) {
                        app(PushSender::class)->send($user, (string) $notification->title, (string) $notification->message, array_filter([
                            'type' => $notification->type ?: 'inbox',
                            'link' => $notification->link,
                            'notification_id' => $notification->id,
                        ], fn ($v) => $v !== null));
                    }
                } catch (\Throwable $e) {
                    Log::info('Inbox push failed', ['notification' => $notification->id, 'error' => $e->getMessage()]);
                }
            });
        });
    }

    protected function casts(): array
    {
        return [
            'is_read' => 'boolean',
            'read_at' => 'datetime',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
