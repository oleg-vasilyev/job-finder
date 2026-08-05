// What the template ships with. A profile still carrying either is a profile
// nobody has read, and scoring it would score the example candidate.
const EXAMPLE_NAME = "Jane Doe";
const EXAMPLE_EMAIL_HOST = "@example.com";

export function isProfileFilled(name: string, email: string): boolean {
  return name !== "" && name !== EXAMPLE_NAME && !email.endsWith(EXAMPLE_EMAIL_HOST);
}
