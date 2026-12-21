import tailwind from "@tailwindcss/vite";
export default {
	base: "./",
	plugins: [tailwind()],
	test: { include: ["*.test.ts"] },
};
