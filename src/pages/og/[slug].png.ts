import { getCollection } from 'astro:content';
import { generateOgImage } from '../../utils/og-image';

export async function getStaticPaths() {
	const posts = await getCollection('writing');
	return posts.map((post) => ({
		params: { slug: post.id },
		props: { title: post.data.title, description: post.data.description },
	}));
}

export async function GET({ props }: { props: { title: string; description: string } }) {
	const png = await generateOgImage({
		title: props.title,
		description: props.description,
		type: 'blog',
	});

	return new Response(new Uint8Array(png), {
		headers: {
			'Content-Type': 'image/png',
			'Cache-Control': 'public, max-age=31536000, immutable',
		},
	});
}