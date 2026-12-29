import { VideoResult } from '../../interfaces/interface';

export function selectTrailer(
  videos: readonly VideoResult[]
): VideoResult | undefined {
  const youtubeVideos = videos.filter(
    video =>
      video.site === 'YouTube' &&
      typeof video.key === 'string' &&
      video.key.trim().length > 0
  );
  return (
    youtubeVideos.find(
      video => video.type === 'Trailer' && video.official === true
    ) ??
    youtubeVideos.find(video => video.type === 'Trailer') ??
    youtubeVideos.find(video => video.type === 'Teaser')
  );
}

/** Details pages accept only explicitly English metadata. */
export function selectEnglishTrailer(
  videos: readonly VideoResult[]
): VideoResult | undefined {
  return selectTrailer(videos.filter(video => video.iso_639_1 === 'en'));
}
