<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** Invite to the consultancy portal (docs/spec/11 §2). Carries the independence disclosure (rule 15). */
class TeamInviteMail extends Mailable
{
    use Queueable;

    public function __construct(public string $consultancy, public string $roleLabel, public string $url, public int $days) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "Join {$this->consultancy} on InterviewReady");
    }

    public function content(): Content
    {
        $e = fn (string $s) => htmlspecialchars($s, ENT_QUOTES);

        return new Content(htmlString: '<p>You have been invited to join <strong>'.$e($this->consultancy).'</strong> on InterviewReady as '.$e($this->roleLabel).'.</p>'
            .'<p><a href="'.$e($this->url).'">Accept the invite</a> (valid for '.$this->days.' days). If you did not expect this, ignore this email.</p>'
            .'<p style="color:#666;font-size:12px">InterviewReady is independent and not affiliated with any UK university, UKVI or the Home Office.</p>');
    }
}
