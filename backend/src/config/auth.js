import "dotenv/config";

const jwtSecret =
  String(
    process.env.JWT_SECRET ||
      "",
  ).trim();

if (!jwtSecret) {
  throw new Error(
    "A variável JWT_SECRET não foi configurada no arquivo .env.",
  );
}

if (
  jwtSecret.length <
  32
) {
  throw new Error(
    "A variável JWT_SECRET deve possuir pelo menos 32 caracteres.",
  );
}

const authConfig = {
  jwtSecret,

  jwtExpiresIn:
    String(
      process.env.JWT_EXPIRES_IN ||
        "8h",
    ).trim(),
};

export default authConfig;