const EXAMPLE_NAME = "Jane Doe";
const EXAMPLE_EMAIL_HOST = "@example.com";

export function isProfileFilled(name: string, email: string): boolean {
  return name !== "" && name !== EXAMPLE_NAME && !email.endsWith(EXAMPLE_EMAIL_HOST);
}
