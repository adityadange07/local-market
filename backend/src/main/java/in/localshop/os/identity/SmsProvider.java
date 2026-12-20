package in.localshop.os.identity;

/** Vendor boundary for SMS delivery. Production implementations must never log or persist an OTP in plaintext. */
public interface SmsProvider {

    void sendOtp(String phoneE164, OtpPurpose purpose, String code);
}
