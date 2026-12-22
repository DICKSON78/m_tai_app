<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OtpCodeMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public string $code, public string $purpose, public string $name, public int $minutes) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "M-TAI code: {$this->code}");
    }

    public function content(): Content
    {
        return new Content(view: 'emails.otp-code', with: [
            'code' => $this->code,
            'name' => $this->name,
            'minutes' => $this->minutes,
            'intro' => match ($this->purpose) {
                'reset' => 'Use this code to reset your M-TAI password.',
                'verify' => 'Use this code to confirm your email and finish setting up your M-TAI account.',
                default => 'Use this code to finish signing in to M-TAI on a new device.',
            },
        ]);
    }
}
