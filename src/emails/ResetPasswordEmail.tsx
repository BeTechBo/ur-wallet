import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
  Tailwind,
} from "@react-email/components";
import * as React from "react";

interface ResetPasswordEmailProps {
  resetUrl?: string;
}

export const ResetPasswordEmail = ({
  resetUrl = "https://urwallet.vercel.app/auth/reset-password",
}: ResetPasswordEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Reset your UR Wallet password</Preview>
      <Tailwind>
        <Body className="bg-[#FCF8F2] font-sans my-auto mx-auto pt-[40px] pb-[40px]">
          <Container className="bg-white border border-[#E8DFD5] rounded-2xl mx-auto p-10 max-w-[500px] shadow-sm">
            <Text className="text-[#324b4c] text-3xl text-center m-0 mb-2">
              ✝
            </Text>

            <Heading className="text-[#324b4c] text-2xl font-bold text-center mt-0 p-0 tracking-tight">
              Reset Your Password
            </Heading>

            <Text className="text-[#324b4c]/70 text-center text-base mt-1 mb-0">
              The Upper Room Community Wallet
            </Text>

            <Hr className="border-[#E8DFD5] my-6" />

            <Text className="text-[#324b4c] text-base leading-6 mt-0">
              We received a request to reset the password for your UR Wallet account. Click the button below to choose a new password:
            </Text>

            <Section className="text-center mt-8 mb-8">
              <Button
                className="bg-[#324b4c] rounded-xl text-white text-base font-bold no-underline text-center px-8 py-4"
                href={resetUrl}
              >
                Reset My Password
              </Button>
            </Section>

            <Text className="text-[#324b4c]/60 text-xs leading-5 text-center m-0">
              If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
            </Text>

            <Hr className="border-[#E8DFD5] my-6" />

            <Text className="text-[#8898aa] text-xs leading-5 text-center m-0">
              Please do NOT reply to this email. This is an auto generated message.
            </Text>
          </Container>

          <Container className="mx-auto w-[500px] bg-[#324b4c] rounded-b-xl p-8 text-center mt-0 shadow-md border-t-4 border-[#d88452]">
            <Text className="text-[#FCF8F2] text-xl font-black m-0 tracking-[0.15em] uppercase">
              The Upper Room
            </Text>
            <Text className="text-[#d88452] text-[10px] font-bold uppercase tracking-[0.3em] mt-2 mb-0">
              Community Wallet
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

export default ResetPasswordEmail;
